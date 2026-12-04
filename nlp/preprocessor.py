import re
import nltk

try:
    nltk.data.find("tokenizers/punkt_tab")
except LookupError:
    nltk.download("punkt_tab", quiet=True)

from nltk.tokenize import sent_tokenize


def _clean_text(text: str) -> str:
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"[ \t]+", " ", text)
    lines = text.split("\n")
    lines = [l.strip() for l in lines if l.strip()]
    lines = [l for l in lines if not re.fullmatch(r"[\d\s\.\-]+", l)]
    lines = [l for l in lines if len(l) > 20]
    return "\n".join(lines)


def _split_into_segments(text: str) -> list:
    sentences = sent_tokenize(text)
    segments = [s.strip() for s in sentences if len(s.strip()) > 30]
    return segments


def preprocess_policy_text(raw_text: str) -> dict:
    if not raw_text or not raw_text.strip():
        return {"cleaned_text": "", "segments": [], "segment_count": 0}

    cleaned = _clean_text(raw_text)
    segments = _split_into_segments(cleaned)

    return {
        "cleaned_text": cleaned,
        "segments": segments,
        "segment_count": len(segments),
    }