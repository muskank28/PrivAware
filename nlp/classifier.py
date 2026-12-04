import requests
from nlp.runpod_config import CLASSIFY_URL

VALID_LABELS = [
    "Data Retention",
    "Data Security",
    "Do Not Track",
    "First Party Collection/Use",
    "International and Specific Audiences",
    "Introductory/Generic",
    "Policy Change",
    "Practice not covered",
    "Privacy contact information",
    "Third Party Sharing/Collection",
    "User Access, Edit and Deletion",
    "User Choice/Control",
]

BATCH_SIZE = 50


class ClassifierUnavailable(Exception):
    """Raised when the inference server cannot be reached or returns an error."""


def classify_segments(segments: list) -> list:
    """
    Sends segments to RunPod where the real Qwen3-8B + LoRA model runs, in
    smaller batches rather than all at once. This keeps each request well
    within a reasonable timeout.

    If the server cannot be reached (or returns an error) for any batch,
    raises ClassifierUnavailable. The pipeline then reports policy analysis
    as unavailable instead of mixing in fake keyword-based results.

    Returns list of dicts: {"text": ..., "labels": [...]}
    """
    all_results = []
    total = len(segments)

    for start in range(0, total, BATCH_SIZE):
        batch = segments[start:start + BATCH_SIZE]
        batch_num = start // BATCH_SIZE + 1
        total_batches = (total + BATCH_SIZE - 1) // BATCH_SIZE

        print(f"  Batch {batch_num}/{total_batches} ({len(batch)} segments)...")

        try:
            response = requests.post(
                f"{CLASSIFY_URL}/classify",
                json={"segments": batch},
                timeout=(10, 180),  # 10s to connect, 180s to respond
            )
            response.raise_for_status()
            all_results.extend(response.json()["classified"])

        except Exception as e:
            print(f"    Qwen API error on batch {batch_num}: {e}")
            raise ClassifierUnavailable(str(e)) from e

    return all_results


# ---------------------------------------------------------------------------
# Keyword stub classifier. NOT used by the pipeline any more (it produced
# fake-looking results when the server was down). Kept only so any test
# scripts that import it do not break.
# ---------------------------------------------------------------------------

def _fallback_classify(segments: list) -> list:
    return [{"text": s, "labels": _stub_classify(s)} for s in segments]


def _stub_classify(text: str) -> list:
    text_lower = text.lower()
    labels = []
    if any(w in text_lower for w in ["we collect", "we gather", "information we", "data we collect"]):
        labels.append("First Party Collection/Use")
    if any(w in text_lower for w in ["third party", "third-party", "partners", "advertisers", "share with"]):
        labels.append("Third Party Sharing/Collection")
    if any(w in text_lower for w in ["retain", "retention", "keep your data", "stored for", "delete after"]):
        labels.append("Data Retention")
    if any(w in text_lower for w in ["encrypt", "secure", "security", "protect", "ssl", "tls"]):
        labels.append("Data Security")
    if any(w in text_lower for w in ["opt out", "opt-out", "you can choose", "you may", "unsubscribe"]):
        labels.append("User Choice/Control")
    if any(w in text_lower for w in ["access your", "delete your", "right to", "request deletion"]):
        labels.append("User Access, Edit and Deletion")
    if any(w in text_lower for w in ["do not track", "dnt", "tracking signals"]):
        labels.append("Do Not Track")
    if any(w in text_lower for w in ["children", "gdpr", "coppa", "california", "european"]):
        labels.append("International and Specific Audiences")
    if not labels:
        labels.append("Introductory/Generic")
    return labels