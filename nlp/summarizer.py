import re
import requests
from nlp.runpod_config import SUMMARIZE_URL

MAX_SEGMENTS_PER_LABEL = 3
MAX_CHARS_PER_SEGMENT = 300

# (connect timeout, read timeout) in seconds
REQUEST_TIMEOUT = (10, 150)

# These categories carry no actionable signal for extraction or stance-check.
# Filtering them before building the compact representation reduces prompt size
# and speeds up all three server-side inference calls.
SKIP_IN_SUMMARIZATION = {"Introductory/Generic", "Practice not covered"}


# ---------------------------------------------------------------------------
# Evidence guard
# ---------------------------------------------------------------------------
# The stance-check is a generative step and sometimes returns a flag whose own
# evidence text does not support it (e.g. "no notice of changes" flagged when
# the evidence says users are notified 30 days ahead). This guard re-checks
# each flag against its own evidence text with plain keyword rules. It uses no
# model, so it adds no randomness. It can only REMOVE flags, never add them.
#
# Only 3 of the 5 flags have a rule. indefinite_retention and
# unnamed_third_parties cannot be judged reliably by keywords, so they are
# always kept.

_NO_NOTICE_PHRASES = re.compile(
    r"without (any |prior |advance )?(notice|notification)"
    r"|no (prior |advance )?notice"
    r"|(not|never) (be )?notif"
)
_NOTICE_WORDS = re.compile(r"notif|notice")

_TRANSFER_WORDS = re.compile(
    r"transfer|cross-border|international|countries|abroad|overseas|globally"
)
_NAMED_SAFEGUARDS = re.compile(
    r"standard contractual clauses|adequacy decision|binding corporate rules"
    r"|data privacy framework|privacy shield"
)

_LAW_ENFORCEMENT_WORDS = re.compile(
    r"law enforcement|police|government|authorit"
)
_LEGAL_MANDATE_WORDS = re.compile(
    r"required by law|legally required|legal obligation|legal process"
    r"|court order|subpoena|valid (legal )?request|warrant"
)


def _evidence_supports_flag(taxonomy_id: str, evidence: str) -> bool:
    """True if the flag's evidence text is consistent with the flag."""
    e = (evidence or "").lower()

    if taxonomy_id == "terms_change_no_notice":
        # Flag means: policy can change AND there is no commitment to notify.
        if _NO_NOTICE_PHRASES.search(e):
            return True
        return not _NOTICE_WORDS.search(e)

    if taxonomy_id == "weak_jurisdiction_transfer":
        # Flag means: data is transferred internationally AND no named safeguard.
        if _NAMED_SAFEGUARDS.search(e):
            return False
        return bool(_TRANSFER_WORDS.search(e))

    if taxonomy_id == "law_enforcement_no_qualifier":
        # Flag means: shared with law enforcement AND no explicit legal mandate.
        if _LEGAL_MANDATE_WORDS.search(e):
            return False
        return bool(_LAW_ENFORCEMENT_WORDS.search(e))

    # indefinite_retention, unnamed_third_parties: no reliable keyword rule
    return True


def _apply_evidence_guard(flags: list) -> tuple[list, list]:
    kept, dropped = [], []
    for flag in flags:
        if _evidence_supports_flag(flag.get("taxonomy_id"), flag.get("evidence", "")):
            kept.append(flag)
        else:
            dropped.append(flag)
    return kept, dropped


def summarize_policy(classified_segments: list) -> dict:
    grouped = _group_by_label(classified_segments)
    grouped = {k: v for k, v in grouped.items() if k not in SKIP_IN_SUMMARIZATION}
    compact_text = _build_compact_representation(grouped)

    try:
        response = requests.post(
            f"{SUMMARIZE_URL}/summarize",
            json={"policy_text": compact_text},
            timeout=REQUEST_TIMEOUT,
        )
        response.raise_for_status()
        result = response.json()

        kept_flags, dropped_flags = _apply_evidence_guard(
            result.get("concerning_flags", [])
        )
        for f in dropped_flags:
            print(f"  Evidence guard dropped [{f.get('taxonomy_id')}]: "
                  f"evidence does not support the flag")

        return {
            "summary": result["summary"],
            "extracted_facts": result.get("extracted_facts"),
            "concerning_flags": kept_flags,
            "dropped_flags": dropped_flags,
            "flags_parse_ok": result.get("flags_parse_ok", True),
            "category_summaries": result.get("category_summaries", {}),
            "source": "qwen",
        }

    except Exception as e:
        print(f"  Qwen summarization API error: {e}")
        print(f"  Falling back to templated summary...")
        return {
            "summary": _fallback_summary(grouped),
            "extracted_facts": None,
            "concerning_flags": [],
            "dropped_flags": [],
            "flags_parse_ok": False,
            "category_summaries": {},
            "source": "fallback",
        }


def _group_by_label(classified_segments: list) -> dict:
    grouped = {}
    for seg in classified_segments:
        text = seg.get("text", "").strip()
        labels = seg.get("labels", [])
        if not text or not labels:
            continue
        for label in labels:
            grouped.setdefault(label, []).append(text)
    return grouped


def _build_compact_representation(grouped: dict) -> str:
    lines = []
    for label, texts in grouped.items():
        sample = texts[:MAX_SEGMENTS_PER_LABEL]
        trimmed = [t[:MAX_CHARS_PER_SEGMENT] for t in sample]
        lines.append(f"[{label}]")
        lines.extend(f"- {t}" for t in trimmed)
    return "\n".join(lines)


def _fallback_summary(grouped: dict) -> str:
    if not grouped:
        return "No classifiable privacy practices were found in this policy."

    labels_found = list(grouped.keys())
    label_list = ", ".join(labels_found)
    return (
        f"This privacy policy addresses the following areas: {label_list}. "
        f"A detailed plain-English summary could not be generated automatically; "
        f"please refer to the classified segments tab for specifics."
    )