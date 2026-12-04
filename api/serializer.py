"""
serializer.py — transforms internal pipeline result into frontend ScanResult shape
Lives at api/serializer.py

Takes the combined output of run_full_scan() + score_scan() and produces
a dict matching the ScanResult Pydantic model in models.py.

Nothing in here touches the pipeline or the DB — pure data transformation.

Sentinel convention: a score of -1 means "not available".
  - policyScore  = -1 when the policy was not found / not analyzed
  - behavioralScore = -1 when the behavioral scan was blocked (bot detection)
  - overallScore = -1 when no score could be calculated at all
"""

import logging
from urllib.parse import urlparse

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Severity mapping — internal int (1-5) → frontend string
# ---------------------------------------------------------------------------

def _severity_int_to_str(severity: int) -> str:
    if severity >= 4:
        return "high"
    elif severity >= 2:
        return "medium"
    else:
        return "low"


# ---------------------------------------------------------------------------
# OPP-115 label → frontend-friendly display name
# Normalizes classifier output labels to human-readable category names
# ---------------------------------------------------------------------------

OPP115_DISPLAY_NAMES = {
    "First Party Collection/Use":         "First Party Data Collection",
    "Third Party Sharing/Collection":     "Third Party Sharing",
    "Data Retention":                     "Data Retention",
    "Data Security":                      "Security",
    "User Choice/Control":                "User Control",
    "User Access, Edit and Deletion":     "User Rights",
    "Do Not Track":                       "Do Not Track",
    "International and Specific Audiences": "International Transfers",
    "Introductory/Generic":               "General",
    "Practice not covered":               "Other Practices",
    "Privacy contact information":        "Privacy Contact",
    "Policy Change":                      "Policy Changes",
}

# Categories to skip in policySegments — no actionable signal for the user
SKIP_IN_SEGMENTS = {"Introductory/Generic", "Practice not covered", "Privacy contact information"}


# ---------------------------------------------------------------------------
# Absence flag → human-readable missing section name + level
# ---------------------------------------------------------------------------

ABSENCE_FLAG_DISPLAY = {
    "no_retention_period":       ("Data Retention Period",      "critical"),
    "no_user_rights_section":    ("User Rights & Deletion",     "critical"),
    "generic_only_no_specifics": ("Specific Data Practices",    "critical"),
    "vague_security_language":   ("Data Security Details",      "important"),
    "dnt_not_addressed":         ("Do Not Track Policy",        "recommended"),
    "no_user_control_mention":   ("User Control Options",       "important"),
}


# ---------------------------------------------------------------------------
# Permissions — the 4 types we actually intercept
# ---------------------------------------------------------------------------

PERMISSION_CONFIG = {
    "geolocation":   ("Location",      "high"),
    "camera":        ("Camera",        "high"),
    "microphone":    ("Microphone",    "high"),
    "notifications": ("Notifications", "medium"),
}


# ---------------------------------------------------------------------------
# Hardcoded placeholder recommendations (replaced with LLM engine post-defense)
# ---------------------------------------------------------------------------

PLACEHOLDER_RECOMMENDATIONS = [
    {
        "title": "Review third-party cookie settings",
        "description": (
            "This site uses third-party cookies that may track your activity "
            "across the web. Consider using your browser's cookie controls to "
            "limit third-party cookies."
        ),
        "icon": "shield",
        "priority": "high",
    },
    {
        "title": "Check your privacy settings",
        "description": (
            "Most sites offer privacy controls in your account settings. "
            "Review what data collection you can opt out of, especially "
            "for advertising and analytics."
        ),
        "icon": "lock",
        "priority": "medium",
    },
    {
        "title": "Read the full privacy policy",
        "description": (
            "The privacy policy contains important details about how your "
            "data is used and shared. Pay attention to sections on third-party "
            "sharing and data retention."
        ),
        "icon": "file-text",
        "priority": "medium",
    },
    {
        "title": "Use a privacy-focused browser extension",
        "description": (
            "Extensions like uBlock Origin or Privacy Badger can block "
            "trackers and reduce the amount of data collected about you "
            "while browsing."
        ),
        "icon": "x-circle",
        "priority": "low",
    },
]


# ---------------------------------------------------------------------------
# Score helper
# ---------------------------------------------------------------------------

def _score_or_unavailable(value) -> int:
    """Rounds a score to int, or returns -1 if it is None / not a number."""
    if value is None:
        return -1
    try:
        return int(round(value))
    except (TypeError, ValueError):
        return -1


# ---------------------------------------------------------------------------
# Cookie serialization
# ---------------------------------------------------------------------------

def _serialize_cookies(cookies: list) -> list:
    """
    Returns only tracker cookies, mapped to frontend Cookie shape.
    Non-tracker cookies are excluded — no signal for the user.
    """
    result = []
    for cookie in cookies:
        if not cookie.get("is_tracker"):
            continue
        severity_int = cookie.get("severity", 1)
        result.append({
            "name":     cookie.get("name", "unknown"),
            "domain":   cookie.get("domain", "unknown"),
            "purpose":  cookie.get("cookie_type", "Tracking"),
            "severity": _severity_int_to_str(severity_int),
        })
    return result


# ---------------------------------------------------------------------------
# Tracker serialization
# ---------------------------------------------------------------------------

def _serialize_trackers(network_requests: list) -> list:
    """
    Returns only tracker network requests, mapped to frontend Tracker shape.
    Deduplicates by company name — multiple requests to the same tracker
    company are collapsed into one entry showing the highest severity.
    """
    seen: dict[str, dict] = {}
    for req in network_requests:
        if not req.get("is_tracker"):
            continue
        company = req.get("tracker_owner", "Unknown")
        severity_int = req.get("severity", 1)
        categories = req.get("tracker_categories", [])
        category = categories[0] if categories else "Tracking"

        if company not in seen or severity_int > seen[company]["_severity_int"]:
            seen[company] = {
                "company":       company,
                "category":      category,
                "severity":      _severity_int_to_str(severity_int),
                "_severity_int": severity_int,
            }

    result = []
    for entry in seen.values():
        result.append({
            "company":  entry["company"],
            "category": entry["category"],
            "severity": entry["severity"],
        })
    return result


# ---------------------------------------------------------------------------
# Permission serialization
# ---------------------------------------------------------------------------

def _serialize_permissions(permissions: list) -> list:
    """
    Always returns all 4 intercepted permission types.
    Marks requested=True only for those that actually fired.
    permissions is a list of strings e.g. ["geolocation", "camera"]
    """
    requested_set = set(permissions)
    result = []
    for perm_key, (display_name, severity_str) in PERMISSION_CONFIG.items():
        result.append({
            "name":      display_name,
            "requested": perm_key in requested_set,
            "severity":  severity_str,
        })
    return result


# ---------------------------------------------------------------------------
# Policy segment serialization
# ---------------------------------------------------------------------------

def _serialize_policy_segments(classified: list, category_summaries: dict = None) -> list:
    """
    Groups classified segments by OPP-115 label.
    Uses LLM-generated per-category summary if available (from RunPod),
    falls back to first 1-2 sentences of raw segment text.
    Skips non-actionable categories.
    """
    if not classified:
        return []

    # Group segments by label
    grouped: dict[str, list[str]] = {}
    for seg in classified:
        text = seg.get("text", "").strip()
        labels = seg.get("labels", [])
        if not text or not labels:
            continue
        for label in labels:
            if label in SKIP_IN_SEGMENTS:
                continue
            grouped.setdefault(label, []).append(text)

    result = []
    for label, texts in grouped.items():
        display_name = OPP115_DISPLAY_NAMES.get(label, label)

        # Use LLM category summary if available, else fall back to raw text
        if category_summaries and label in category_summaries:
            summary = category_summaries[label]
        else:
            first_text = texts[0] if texts else ""
            summary = _extract_first_sentences(first_text, max_sentences=2)

        result.append({
            "category": display_name,
            "summary":  summary,
        })

    return result


def _extract_first_sentences(text: str, max_sentences: int = 2) -> str:
    """Extracts the first N sentences from a text string."""
    if not text:
        return ""
    import re
    sentences = re.split(r'(?<=[.!?])\s+', text.strip())
    selected = sentences[:max_sentences]
    result = " ".join(selected)
    if result and result[-1] not in ".!?":
        result += "."
    return result


# ---------------------------------------------------------------------------
# Missing sections serialization
# ---------------------------------------------------------------------------

def _serialize_missing_sections(absence_flags: list) -> list:
    """
    Maps absence flags from risk_scorer to frontend MissingSection shape.
    Only includes flags that have a display mapping.
    """
    result = []
    for flag in absence_flags:
        if flag in ABSENCE_FLAG_DISPLAY:
            name, level = ABSENCE_FLAG_DISPLAY[flag]
            result.append({
                "name":  name,
                "level": level,
            })
    return result


# ---------------------------------------------------------------------------
# Positive findings
# ---------------------------------------------------------------------------

def _derive_positive_findings(
    classified: list,
    behavioral: dict,
    behavioral_blocked: bool = False,
) -> list[str]:
    """
    Derives positive findings from present OPP-115 categories and
    behavioral data. These are genuinely good signals, not just absence
    of bad ones.

    If the behavioral scan was blocked, behavioral findings are skipped:
    "no trackers detected" would be false reassurance when we could not
    observe the site at all.
    """
    findings = []
    present_labels = set()
    for seg in classified:
        for label in seg.get("labels", []):
            present_labels.add(label)

    # Policy-based positive signals
    if "Data Security" in present_labels:
        findings.append("Privacy policy includes data security measures")
    if "User Access, Edit and Deletion" in present_labels:
        findings.append("Policy covers user rights to access and delete data")
    if "User Choice/Control" in present_labels:
        findings.append("Policy describes opt-out and user control options")
    if "Do Not Track" in present_labels:
        findings.append("Policy addresses Do Not Track signals")

    if behavioral_blocked:
        return findings

    # Behavioral positive signals
    cookies = behavioral.get("cookies", [])
    tracker_cookies = [c for c in cookies if c.get("is_tracker")]
    if len(tracker_cookies) == 0:
        findings.append("No tracking cookies detected")

    network_requests = behavioral.get("network_requests", [])
    tracker_requests = [r for r in network_requests if r.get("is_tracker")]
    if len(tracker_requests) == 0:
        findings.append("No third-party trackers detected in network requests")

    permissions = behavioral.get("permissions", [])
    if len(permissions) == 0:
        findings.append("No sensitive browser permissions requested")

    return findings


# ---------------------------------------------------------------------------
# Plain English summary
# ---------------------------------------------------------------------------

def _get_plain_english(summary_result: dict) -> str:
    """
    Returns the plain English summary from the summarizer.
    Falls back to a generic message if summarization failed or was skipped.
    """
    if not summary_result:
        return (
            "Automated policy summarization was not available for this scan. "
            "Please refer to the policy breakdown below for details."
        )
    summary = summary_result.get("summary")
    if not summary:
        source = summary_result.get("source", "unknown")
        if source == "fallback":
            return (
                "A detailed summary could not be generated for this policy. "
                "Please refer to the classified segments below."
            )
        return (
            "Policy summary unavailable. "
            "Please refer to the policy breakdown below for details."
        )
    return summary


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def serialize_scan_result(pipeline_result: dict) -> dict:
    """
    Main entry point. Transforms the internal pipeline result into the
    frontend ScanResult shape.

    Args:
        pipeline_result: combined output of run_full_scan() with score_scan()
                         result attached as pipeline_result["score"]

    Returns:
        Dict matching the ScanResult Pydantic model. Ready to return from
        the FastAPI endpoint.
    """
    behavioral = pipeline_result.get("behavioral") or {}
    policy     = pipeline_result.get("policy") or {}
    summary_result = pipeline_result.get("summary_result") or {}
    score      = pipeline_result.get("score") or {}

    # Behavioral scan blocked (bot detection etc.) -> behavior is UNKNOWN
    behavioral_blocked = bool(behavioral.get("error"))

    # --- Scores (-1 = not available) ---
    basis = score.get("basis")
    if basis == "none":
        overall_score = -1
    else:
        overall_score = _score_or_unavailable(score.get("final_score"))

    behavioral_score = _score_or_unavailable(
        score.get("breakdown", {}).get("behavioral", {}).get("score")
    )
    policy_score = _score_or_unavailable(
        score.get("breakdown", {}).get("policy", {}).get("score")
    )

    # --- Classified segments (empty list if no policy) ---
    classified = policy.get("classified", [])

    # --- Absence flags (empty list if no policy) ---
    absence_flags = score.get("breakdown", {}).get("policy", {}).get("absence_flags", [])

    # --- Cookies / trackers / permissions ---
    # If blocked, return empty lists. Permissions are left empty (not the
    # usual "4 permissions, none requested") so the UI doesn't imply we
    # checked and found nothing.
    cookies = _serialize_cookies(behavioral.get("cookies", []))
    trackers = _serialize_trackers(behavioral.get("network_requests", []))
    if behavioral_blocked:
        permissions = []
    else:
        permissions = _serialize_permissions(behavioral.get("permissions", []))

    # --- Category summaries from RunPod (empty dict if not available) ---
    category_summaries = summary_result.get("category_summaries", {})
    
    # --- Policy segments ---
    policy_segments = _serialize_policy_segments(classified, category_summaries)

    # --- Missing sections ---
    missing_sections = _serialize_missing_sections(absence_flags)

    # --- Positive findings ---
    positive_findings = _derive_positive_findings(
        classified, behavioral, behavioral_blocked
    )

    # --- Plain English ---
    plain_english = _get_plain_english(summary_result)

    # --- User notice ---
    user_notice = score.get("user_notice")
    if behavioral_blocked and not user_notice:
        user_notice = (
            "This site blocked our automated browser, so its behavior "
            "(cookies, trackers, permissions) could not be observed."
        )

    # --- Normalized URL ---
    raw_url = pipeline_result.get("url", "")
    parsed  = urlparse(raw_url)
    display_url = f"{parsed.scheme}://{parsed.netloc}"

    return {
        "url":              display_url,
        "overallScore":     overall_score,
        "behavioralScore":  behavioral_score,
        "policyScore":      policy_score,
        "plainEnglish":     plain_english,
        "cookies":          cookies,
        "trackers":         trackers,
        "permissions":      permissions,
        "policySegments":   policy_segments,
        "missingSections":  missing_sections,
        "positiveFindings": positive_findings,
        "recommendations":  PLACEHOLDER_RECOMMENDATIONS,
        "userNotice":       user_notice,
    }