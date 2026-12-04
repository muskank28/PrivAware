"""
PrivAware Risk Scoring Engine
risk_scorer.py — lives at FYP project root, called from run_full_scan.py

Takes:
  - behavioral_data: dict  (the "behavioral" key from run_full_scan output)
  - policy_data: dict      (the "policy" key from run_full_scan output)
  - summary_result: dict   (output of nlp/summarizer.py summarize_policy())
                           contains "concerning_flags" list

Returns: dict with final score, sub-scores, breakdown, and all intermediate values
for dashboard display and audit.

Design principles (documented for defense):
  - Behavioral signals grouped into 4 risk dimensions, dampened per-dimension
    with an asymptotic curve (1 - e^(-k*x)) so repeated cheap signals can't
    arithmetically swamp a single severe signal
  - Policy risk split into two pools: absence flags (uncertainty-based, lower
    weight) and disclosed-practice flags from stance-check (certainty-based,
    higher weight). Pools blended 0.6/0.4 disclosed/absence
  - Final score combines behavioral (0.6) + policy (0.4) with an anti-dilution
    penalty so one severely bad axis can't be hidden by a mediocre other axis
  - All k constants and weights are starting values — validated empirically
    against PRD §21.1 test sites (DuckDuckGo/Wikipedia/ProtonMail vs known
    heavy-tracking sites). Adjust if known-good sites score too high or
    known-bad sites score too low
  - Policy absent or unanalyzable (not found, page timed out, analysis server
    unavailable) → reweight to 100% behavioral, reason-coded notice to user
  - Behavioral scan failed (bot detection, page load failure) → behavioral risk
    is treated as UNKNOWN, not zero. Score falls back to policy-only with a
    notice. If the policy is also unavailable, no score is produced.
  - Stance-check flags (concerning_flags) are lower-certainty than behavioral
    signals — they come from a generative model prompt, not direct observation.
    Weighted accordingly: disclosed-practice pool weighted lower than behavioral
    in the final blend. Documented limitation: data_selling removed from
    stance taxonomy due to systematic false positives on advertising language;
    captured via behavioral tracker categories instead.
"""

import math
from enum import Enum


# ---------------------------------------------------------------------------
# Policy absence reason codes
# ---------------------------------------------------------------------------
class PolicyAbsenceReason(str, Enum):
    NOT_FOUND = "no_policy_found"
    INACCESSIBLE = "policy_inaccessible"
    NON_ENGLISH = "policy_non_english"
    ANALYSIS_UNAVAILABLE = "policy_analysis_unavailable"
    SCAN_TIMED_OUT = "scan_timed_out"


# ---------------------------------------------------------------------------
# Behavioral signal dimensions and k constants
# ---------------------------------------------------------------------------

# Per-dimension dampening constants. These are empirically tunable starting
# values. Raise k → curve saturates faster (site hits high score with fewer
# signals). Lower k → more signals needed to reach high scores.
K_DIM = {
    "identification": 0.40,   # fingerprinting — saturates fast, one script is already bad
    "cross_site":     0.30,   # persistent cross-site trackers
    "permissions":    0.35,   # sensitive permission requests
    "volume":         0.15,   # raw count of third-party domains/cookies, saturates slowly
}

# How much each dimension contributes to the final behavioral score.
# identification > cross_site because fingerprinting is harder to block/opt out of.
# volume lowest because it's a weak proxy for harm vs. the technique-based dims.
DIMENSION_WEIGHTS = {
    "identification": 0.35,
    "cross_site":     0.40,
    "permissions":    0.20,
    "volume":         0.05,
}

# Tracker categories from DuckDuckGo Tracker Radar that indicate
# fingerprinting-level identification risk (maps to identification dimension).
FINGERPRINTING_CATEGORIES = {
    "Fingerprinting",
    "Canvas Fingerprinting",
    "Browser Fingerprinting",
}

# Categories indicating cross-site persistent tracking.
CROSS_SITE_CATEGORIES = {
    "Ad Motivated Tracking",
    "Advertising",
    "Action Pixels",
    "Audience Measurement",
}

# Categories indicating analytics (maps to volume dimension, not cross-site,
# since analytics alone is lower risk than cross-site ID tracking).
ANALYTICS_CATEGORIES = {
    "Analytics",
    "Session Replay",
}

# Sensitive permission types.
SENSITIVE_PERMISSIONS = {"geolocation", "microphone", "camera"}
LOW_PERMISSIONS = {"notifications", "clipboard-read", "clipboard-write"}


def _dim_score(severities: list[float], k: float) -> float:
    """Asymptotic 0-1 score for one dimension given a list of signal severities."""
    if not severities:
        return 0.0
    raw = sum(severities)
    return 1.0 - math.exp(-k * raw)


def _categorize_cookie(cookie: dict) -> tuple[str, float]:
    """
    Maps a cookie to a behavioral dimension and returns (dimension, severity).
    Returns (None, 0) for cookies with no tracker signal.
    """
    if not cookie.get("is_tracker"):
        return None, 0.0

    severity = cookie.get("severity", 1)
    categories = set(cookie.get("tracker_categories", []))
    fingerprinting_val = cookie.get("fingerprinting", 0)

    # fingerprinting field: 0 = none, 1 = some, 2 = extensive
    if fingerprinting_val >= 2 or categories & FINGERPRINTING_CATEGORIES:
        return "identification", severity
    if categories & CROSS_SITE_CATEGORIES:
        return "cross_site", severity
    # Default tracker cookie → volume dimension
    return "volume", severity


def _categorize_request(request: dict) -> tuple[str, float]:
    """Maps a network request to a dimension and severity."""
    if not request.get("is_tracker"):
        return None, 0.0

    severity = request.get("severity", 1)
    categories = set(request.get("tracker_categories", []))
    fingerprinting_val = request.get("fingerprinting", 0)

    if fingerprinting_val >= 2 or categories & FINGERPRINTING_CATEGORIES:
        return "identification", severity
    if categories & CROSS_SITE_CATEGORIES:
        return "cross_site", severity
    if "Session Replay" in categories:
        return "identification", severity  # session replay = identification-level risk
    return "volume", severity


def compute_behavioral_score(behavioral_data: dict) -> dict:
    """
    Takes the behavioral dict from run_full_scan output and returns a
    behavioral score breakdown.
    """
    dim_signals: dict[str, list[float]] = {
        "identification": [],
        "cross_site": [],
        "permissions": [],
        "volume": [],
    }

    # --- Cookies ---
    for cookie in behavioral_data.get("cookies", []):
        dim, severity = _categorize_cookie(cookie)
        if dim:
            dim_signals[dim].append(severity)

    # --- Network requests ---
    for request in behavioral_data.get("network_requests", []):
        dim, severity = _categorize_request(request)
        if dim:
            dim_signals[dim].append(severity)

    # --- Permissions ---
    # Handle both field names seen in real output
    permissions = behavioral_data.get("permissions", []) or \
                  behavioral_data.get("permissions_requested", [])
    for perm in permissions:
        perm_type = perm if isinstance(perm, str) else perm.get("type", "")
        if perm_type in SENSITIVE_PERMISSIONS:
            dim_signals["permissions"].append(4.0)
        elif perm_type in LOW_PERMISSIONS:
            dim_signals["permissions"].append(2.0)

    # --- Per-dimension scores (0-1) ---
    dim_scores = {
        dim: _dim_score(dim_signals[dim], K_DIM[dim])
        for dim in DIMENSION_WEIGHTS
    }

    # --- Weighted combination → 0-100 ---
    weighted = sum(DIMENSION_WEIGHTS[d] * dim_scores[d] for d in DIMENSION_WEIGHTS)
    behavioral_score = round(weighted * 100, 1)

    return {
        "score": behavioral_score,
        "dimension_scores": {d: round(v * 100, 1) for d, v in dim_scores.items()},
        "dimension_signal_counts": {d: len(v) for d, v in dim_signals.items()},
    }


# ---------------------------------------------------------------------------
# Policy scoring
# ---------------------------------------------------------------------------

# Absence flags — fired when an OPP-115 category is completely absent from
# the classified policy. Uncertainty-based risk (we don't know what they do).
# Weights reflect how important it is for a policy to address this topic.
ABSENCE_FLAG_WEIGHTS = {
    "no_retention_period":      5,
    "no_user_rights_section":   5,
    "generic_only_no_specifics": 4,
    "vague_security_language":  3,
    "dnt_not_addressed":        2,
    "no_user_control_mention":  3,
}

# OPP-115 category → absence flag mapping.
# If a category is completely absent from classified segments, fire the flag.
CATEGORY_TO_ABSENCE_FLAG = {
    "Data Retention":              "no_retention_period",
    "User Access, Edit and Deletion": "no_user_rights_section",
    "Data Security":               "vague_security_language",
    "Do Not Track":                "dnt_not_addressed",
    "User Choice/Control":         "no_user_control_mention",
}

# Disclosed-practice flags from stance-check (concerning_flags).
# Certainty-based risk — the policy explicitly discloses something concerning.
# Weighted higher than absence flags because certainty > uncertainty.
# NOTE: data_selling intentionally excluded from stance-check taxonomy due to
# systematic false positives on advertising language — captured via behavioral
# tracker categories (CROSS_SITE_CATEGORIES) instead.
DISCLOSED_PRACTICE_WEIGHTS = {
    "law_enforcement_no_qualifier": 6,
    "indefinite_retention":         5,
    "unnamed_third_parties":        4,
    "weak_jurisdiction_transfer":   4,
    "terms_change_no_notice":       3,
    "data_selling":                 5,
}

K_ABSENCE = 0.18
K_DISCLOSED = 0.10  # lowered from 0.22 — at 0.22 a single flag scored 67%
                    # of disclosed component which is too aggressive for one
                    # vague retention clause. At 0.10: single flag ~39%,
                    # two flags ~63%, three+ flags ~78%+. Adjust upward once
                    # DistilBERT stance classifier improves recall across all
                    # 6 taxonomy items and more flags fire on real policies.


def _get_present_categories(classified_segments: list) -> set[str]:
    """Returns the set of OPP-115 categories present in classified segments."""
    present = set()
    for seg in classified_segments:
        for label in seg.get("labels", []):
            present.add(label)
    return present


def compute_policy_score(
    policy_data: dict,
    concerning_flags: list[dict],
) -> dict:
    """
    Takes policy data and concerning_flags from the summarizer and returns
    a policy score breakdown.

    Returns None score if policy was not found — caller handles reweighting.
    """
    if not policy_data.get("found", False):
        return {
            "score": None,
            "absence_flags": [],
            "disclosed_flags": [],
            "absence_component": None,
            "disclosed_component": None,
        }

    classified = policy_data.get("classified", [])
    present_categories = _get_present_categories(classified)

    # --- Absence flags ---
    # Also fire a generic-only flag if Introductory/Generic is present but
    # almost nothing substantive is.
    substantive_categories = present_categories - {
        "Introductory/Generic", "Practice not covered", "Privacy contact information"
    }

    absence_flags_fired = []
    for category, flag in CATEGORY_TO_ABSENCE_FLAG.items():
        if category not in present_categories:
            absence_flags_fired.append(flag)

    if len(substantive_categories) <= 2:
        absence_flags_fired.append("generic_only_no_specifics")

    absence_raw = sum(
        ABSENCE_FLAG_WEIGHTS.get(f, 0) for f in absence_flags_fired
    )
    absence_component = 1.0 - math.exp(-K_ABSENCE * absence_raw)

    # --- Disclosed-practice flags from stance-check ---
    # Validate taxonomy_ids against known set, drop unknowns.
    disclosed_flags_fired = []
    for flag in concerning_flags:
        tid = flag.get("taxonomy_id")
        if tid in DISCLOSED_PRACTICE_WEIGHTS:
            disclosed_flags_fired.append(tid)

    disclosed_raw = sum(
        DISCLOSED_PRACTICE_WEIGHTS.get(f, 0) for f in disclosed_flags_fired
    )
    disclosed_component = 1.0 - math.exp(-K_DISCLOSED * disclosed_raw)

    # --- Blend: disclosed weighted higher than absence ---
    combined = disclosed_component * 0.6 + absence_component * 0.4
    policy_score = round(combined * 100, 1)

    return {
        "score": policy_score,
        "absence_flags": absence_flags_fired,
        "disclosed_flags": disclosed_flags_fired,
        "absence_component": round(absence_component * 100, 1),
        "disclosed_component": round(disclosed_component * 100, 1),
    }


# ---------------------------------------------------------------------------
# Final score combination
# ---------------------------------------------------------------------------

BEHAVIORAL_WEIGHT = 0.6
POLICY_WEIGHT = 0.4
PENALTY_THRESHOLD = 75.0
PENALTY_MULTIPLIER = 0.3


def _risk_band(score: float) -> str:
    if score <= 35:
        return "Low Risk"
    elif score <= 65:
        return "Moderate Risk"
    else:
        return "High Risk"


def compute_final_score(
    behavioral_score: float,
    policy_score: float | None,
    absence_reason: PolicyAbsenceReason | None = None,
) -> dict:
    """
    Combines behavioral and policy scores into a final 0-100 risk score.
    If policy_score is None (policy absent), reweights to 100% behavioral.
    """
    if policy_score is None:
        # Policy absent — 100% behavioral, reason-coded notice
        notices = {
            PolicyAbsenceReason.NOT_FOUND:
                "No privacy policy could be located for this site. "
                "Score reflects observed browser behavior only.",
            PolicyAbsenceReason.INACCESSIBLE:
                "This site's privacy policy is behind a login wall and could "
                "not be analyzed. Score reflects observed browser behavior only.",
            PolicyAbsenceReason.NON_ENGLISH:
                "This site's privacy policy is not in English and could not "
                "be analyzed. Score reflects observed browser behavior only.",
            PolicyAbsenceReason.ANALYSIS_UNAVAILABLE:
                "Privacy policy analysis is unavailable right now (the analysis "
                "server could not be reached), so the policy part of the score "
                "is missing. Score reflects observed browser behavior only.",
            PolicyAbsenceReason.SCAN_TIMED_OUT:
                "This site's privacy policy page could not be loaded in time, so "
                "the policy part of the score is missing. Score reflects observed "
                "browser behavior only.",
        }
        return {
            "final_score": behavioral_score,
            "risk_band": _risk_band(behavioral_score),
            "basis": "behavioral_only",
            "absence_reason": absence_reason,
            "user_notice": notices.get(
                absence_reason,
                "Policy could not be analyzed. Score reflects observed behavior only."
            ),
            "penalty_applied": 0.0,
        }

    # --- Weighted blend ---
    base = behavioral_score * BEHAVIORAL_WEIGHT + policy_score * POLICY_WEIGHT

    # --- Anti-dilution penalty ---
    # Prevents a site with one severely bad axis from scoring moderate just
    # because the other axis is mediocre. If either axis exceeds 75, the
    # worse axis pulls the final score upward.
    worse_axis = max(behavioral_score, policy_score)
    penalty = max(0.0, worse_axis - PENALTY_THRESHOLD) * PENALTY_MULTIPLIER
    final = min(100.0, base + penalty)

    return {
        "final_score": round(final, 1),
        "risk_band": _risk_band(final),
        "basis": "combined",
        "behavioral_score": behavioral_score,
        "policy_score": policy_score,
        "base_before_penalty": round(base, 1),
        "penalty_applied": round(penalty, 1),
        "user_notice": None,
    }


def compute_policy_only_final(
    policy_score: float | None,
    absence_reason: PolicyAbsenceReason | None = None,
    kind: str = "blocked",
) -> dict:
    """
    Used when the behavioral scan failed (blocked by the site, or the page
    could not be loaded). Behavioral data is unknown, so we do not treat it
    as zero risk -- score reflects policy only, or no score at all.
    """
    if kind == "load_failed":
        reason_text = (
            "This site could not be loaded in time, so its behavior "
            "(cookies, trackers, permissions) could not be observed."
        )
    else:
        reason_text = (
            "This site blocked our automated browser, so its behavior "
            "(cookies, trackers, permissions) could not be observed."
        )

    if policy_score is None:
        return {
            "final_score": 0.0,
            "risk_band": "Insufficient data",
            "basis": "none",
            "user_notice": (
                reason_text + " No privacy policy could be analyzed either, "
                "so no risk score could be calculated."
            ),
            "penalty_applied": 0.0,
        }
    return {
        "final_score": policy_score,
        "risk_band": _risk_band(policy_score),
        "basis": "policy_only",
        "user_notice": reason_text + " Score reflects privacy policy analysis only.",
        "penalty_applied": 0.0,
    }


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def score_scan(
    behavioral_data: dict,
    policy_data: dict,
    summary_result: dict,
    absence_reason: PolicyAbsenceReason | None = None,
) -> dict:
    """
    Main entry point. Call this after both the behavioral scan and the NLP
    pipeline have completed.

    Args:
        behavioral_data:  The "behavioral" sub-dict from run_full_scan output.
        policy_data:      The "policy" sub-dict from run_full_scan output.
        summary_result:   Output of nlp/summarizer.py summarize_policy().
                          Must contain "concerning_flags" list.
        absence_reason:   PolicyAbsenceReason enum value if policy was not
                          analyzable. Pass None if policy was successfully analyzed.
                          A pipeline-level reason stored in
                          policy_data["absence_reason"] overrides this.

    If the behavioral scan failed (blocked, or page load failed), behavioral
    risk is treated as UNKNOWN, not zero, and the score is policy-only.
    If the policy side failed (analysis server down, timeout), the score is
    behavioral-only with a notice.

    Returns:
        Complete score dict for dashboard display and JSON output.
    """
    concerning_flags = summary_result.get("concerning_flags", []) \
        if summary_result else []

    policy_data = policy_data or {}
    reason_code = policy_data.get("absence_reason")
    if reason_code and not policy_data.get("found", False):
        try:
            absence_reason = PolicyAbsenceReason(reason_code)
        except ValueError:
            pass

    behavioral_error = (behavioral_data or {}).get("error") or ""
    behavioral_blocked = bool(behavioral_error)
    kind = "load_failed" if "load failed" in behavioral_error.lower() else "blocked"

    if behavioral_blocked:
        behavioral = {
            "score": None,
            "dimension_scores": {},
            "dimension_signal_counts": {},
        }
    else:
        behavioral = compute_behavioral_score(behavioral_data)

    policy = compute_policy_score(policy_data, concerning_flags)

    if behavioral_blocked:
        final = compute_policy_only_final(policy["score"], absence_reason, kind)
    else:
        final = compute_final_score(
            behavioral["score"],
            policy["score"],
            absence_reason,
        )

    return {
        "final_score": final["final_score"],
        "risk_band": final["risk_band"],
        "basis": final["basis"],
        "user_notice": final.get("user_notice"),
        "breakdown": {
            "behavioral": {
                "score": behavioral["score"],
                "dimension_scores": behavioral["dimension_scores"],
                "dimension_signal_counts": behavioral["dimension_signal_counts"],
            },
            "policy": {
                "score": policy["score"],
                "absence_flags": policy["absence_flags"],
                "disclosed_flags": policy["disclosed_flags"],
                "absence_component": policy["absence_component"],
                "disclosed_component": policy["disclosed_component"],
            },
            "final_calculation": {
                "base_before_penalty": final.get("base_before_penalty"),
                "penalty_applied": final.get("penalty_applied", 0.0),
            },
        },
    }