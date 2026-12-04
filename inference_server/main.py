import re
import json
import torch
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any
from transformers import AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig
from peft import PeftModel

app = FastAPI(title="PrivAware Inference Server")

print("Loading tokenizer...")
tokenizer = AutoTokenizer.from_pretrained("Qwen/Qwen3-8B")
print("Tokenizer loaded!")

print("Loading base model...")
bnb_config = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_compute_dtype=torch.float16,
    bnb_4bit_use_double_quant=True,
)
base_model = AutoModelForCausalLM.from_pretrained(
    "Qwen/Qwen3-8B",
    quantization_config=bnb_config,
    device_map={"": 0},
)
print("Base model loaded!")

print("Loading LoRA adapter...")
model = PeftModel.from_pretrained(base_model, "muskank28/qwen3-opp115-fyp-final")
model.eval()
print("Model fully loaded and ready!")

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

SYSTEM_PROMPT = (
    "You are a privacy policy classifier. A privacy policy segment may belong to "
    "multiple categories simultaneously. Always output ALL applicable categories, "
    "not just the most obvious one. Output them as a comma-separated list with no explanation.\n\n"
    "Example:\nSegment: We share your data with partners and you can opt out.\n"
    "Output: Third Party Sharing/Collection, User Choice/Control"
)

CATEGORIES_TEXT = "\n".join(f"- {c}" for c in VALID_LABELS)

def _build_prompt(text):
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": (
            f"Classify the following privacy policy segment. "
            f"Output all applicable categories as a comma-separated list.\n\n"
            f"Categories:\n{CATEGORIES_TEXT}\n\nSegment: {text}"
        )},
    ]
    return tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True, enable_thinking=False)

def _parse_labels(raw):
    raw = re.sub(r"<think>.*?</think>", "", raw, flags=re.DOTALL).strip()
    print("RAW LABELS:", repr(raw), flush=True)
    valid = sorted([l for l in VALID_LABELS if l in raw], key=raw.index)
    if not valid:
        valid = ["Introductory/Generic"]
    return valid

def classify_batch(texts):
    if not texts:
        return []
    original_padding_side = tokenizer.padding_side
    tokenizer.padding_side = "left"
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    try:
        prompts = [_build_prompt(t) for t in texts]
        inputs = tokenizer(prompts, return_tensors="pt", padding=True, truncation=True, max_length=1024).to(model.device)
        with torch.no_grad():
            outputs = model.generate(**inputs, max_new_tokens=60, do_sample=False, temperature=None, top_p=None, pad_token_id=tokenizer.eos_token_id)
        input_len = inputs["input_ids"].shape[1]
        results = []
        for i in range(len(texts)):
            new_tokens = outputs[i][input_len:]
            raw = tokenizer.decode(new_tokens, skip_special_tokens=True).strip()
            results.append(_parse_labels(raw))
        return results
    finally:
        tokenizer.padding_side = original_padding_side

class ClassifyRequest(BaseModel):
    segments: List[str]

class ClassifiedSegment(BaseModel):
    text: str
    labels: List[str]

class ClassifyResponse(BaseModel):
    classified: List[ClassifiedSegment]

@app.post("/classify", response_model=ClassifyResponse)
def classify(req: ClassifyRequest):
    try:
        labels_list = classify_batch(req.segments)
        classified = [{"text": seg, "labels": labels} for seg, labels in zip(req.segments, labels_list)]
        return {"classified": classified}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

EXTRACTION_STEP = """Read the privacy policy content below. List ONLY the facts that are explicitly stated in it. Do not add anything not stated. If a topic (such as sharing, retention, security, or contact info) is not mentioned below, do not list anything about it - just skip it.\n\nPolicy content:\n{compact_text}\n\nFacts explicitly stated (as a short bullet list):"""

STANCE_CHECK_STEP = """Here is a list of facts extracted from a privacy policy:\n\n{extracted_facts}\n\nFor each of the 5 checks below, answerYES or NO based strictly on what the facts say. Then output only the YES items as JSON.\n\nCHECK 1 - id: indefinite_retention\nDo the facts describe data retention, AND does that description give NO specific timeframe or concrete user-triggered deletion event a user could hold the company to?\nAnswer YES or NO:\n\nCHECK 2 - id: weak_jurisdiction_transfer\nDo the facts mention transferring data internationally, AND is there NO named safeguard or legal transfer mechanism?\nAnswer YES or NO:\n\nCHECK 3 - id: terms_change_no_notice\nDo the facts say the policy may be updated or changed, AND is there NO commitment to notify users?\nAnswer YES or NO:\n\nCHECK 4 - id: unnamed_third_parties\nDo the facts mention sharing with third parties described only as partners, affiliates, vendors, or third parties with NO specific company names?\nAnswer YES or NO:\n\nCHECK 5 - id: law_enforcement_no_qualifier\nDo the facts mention sharing with law enforcement, AND is there NO explicit legal mandate requirement?\nAnswer YES or NO:\n\nNow output ONLY the checks you answered YES to as a JSON object:\n{{"concerning_flags": [{{"taxonomy_id": "...", "evidence": "specific fact from above that caused YES"}}]}}\n\nIf all answers were NO output exactly: {{"concerning_flags": []}}\n\nJSON output:"""

SUMMARY_STEP = """Here is a list of facts extracted from a privacy policy:\n\n{extracted_facts}\n\nWrite ONE short paragraph explaining these facts in plain English for a non-technical reader, as flowing prose, not a list.\n\nRules:\n- Use ONLY the facts listed above.\n- Do not mention category names or labels.\n- Do not say something is missing.\n- Do not use risk language - stay neutral and descriptive.\n\nSummary:"""

CATEGORY_SUMMARY_STEP = """Here is privacy policy content grouped by category (each category starts with a line like [Category Name]):\n\n{compact_text}\n\nWrite a 1-2 sentence plain English summary for EACH category that appears above. Use only the facts listed under that category. Do not use risk language.\n\nOutput as JSON only:\n{{"category_summaries": {{"Category Name": "1-2 sentence summary."}}}}\nJSON output:"""

MAX_NEW_TOKENS_EXTRACT = 600
MAX_NEW_TOKENS_SUMMARY = 350
MAX_NEW_TOKENS_STANCE = 300
MAX_NEW_TOKENS_CATEGORY = 800
TEMPERATURE = 0.3

SUMMARY_SYSTEM_PROMPT = (
    "You are a careful assistant that explains privacy policies in plain "
    "English for non-technical readers. You never add information that "
    "was not explicitly given to you."
)

VALID_TAXONOMY_IDS = {
    "law_enforcement_no_qualifier",
    "indefinite_retention",
    "unnamed_third_parties",
    "weak_jurisdiction_transfer",
    "terms_change_no_notice",
}

def _run_generation(user_content, max_new_tokens):
    messages = [
        {"role": "system", "content": SUMMARY_SYSTEM_PROMPT},
        {"role": "user", "content": user_content},
    ]
    prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True, enable_thinking=False)
    inputs = tokenizer(prompt, return_tensors="pt").to(model.device)
    with torch.no_grad():
        with model.disable_adapter():
            outputs = model.generate(**inputs, max_new_tokens=max_new_tokens, do_sample=False, temperature=None, top_p=None, pad_token_id=tokenizer.eos_token_id)
    new_tokens = outputs[0][inputs["input_ids"].shape[1]:]
    return tokenizer.decode(new_tokens, skip_special_tokens=True).strip()

def _parse_concerning_flags(raw_stance_output):
    text = raw_stance_output.strip()
    if "```" in text:
        match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
        json_str = match.group(1) if match else text
    else:
        match = re.search(r"(\{.*\})", text, re.DOTALL)
        json_str = match.group(1) if match else text
    try:
        parsed = json.loads(json_str)
        flags = []
        for flag in parsed.get("concerning_flags", []):
            tid = flag.get("taxonomy_id")
            if tid in VALID_TAXONOMY_IDS:
                flags.append(flag)
            else:
                print(f"  [WARN] Dropped invalid taxonomy_id: {tid!r}")
        return flags, True
    except (json.JSONDecodeError, AttributeError) as e:
        print(f"  [WARN] Failed to parse concerning_flags JSON: {e}")
        return [], False

def _parse_category_summaries(raw):
    text = raw.strip()
    if "```" in text:
        match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
        json_str = match.group(1) if match else text
    else:
        match = re.search(r"(\{.*\})", text, re.DOTALL)
        json_str = match.group(1) if match else text
    try:
        parsed = json.loads(json_str)
        return parsed.get("category_summaries", {})
    except Exception as e:
        print(f"  [WARN] Failed to parse category_summaries JSON: {e}")
        return {}

def summarize_text(compact_text):
    extracted_facts = _run_generation(EXTRACTION_STEP.format(compact_text=compact_text), MAX_NEW_TOKENS_EXTRACT)
    raw_stance_output = _run_generation(STANCE_CHECK_STEP.format(extracted_facts=extracted_facts), MAX_NEW_TOKENS_STANCE)
    concerning_flags, flags_parse_ok = _parse_concerning_flags(raw_stance_output)
    summary = _run_generation(SUMMARY_STEP.format(extracted_facts=extracted_facts), MAX_NEW_TOKENS_SUMMARY)
    raw_category_output = _run_generation(CATEGORY_SUMMARY_STEP.format(compact_text=compact_text), MAX_NEW_TOKENS_CATEGORY)
    print("RAW CATEGORY OUTPUT:", repr(raw_category_output), flush=True)
    category_summaries = _parse_category_summaries(raw_category_output)
    return summary, extracted_facts, concerning_flags, flags_parse_ok, category_summaries

class SummarizeRequest(BaseModel):
    policy_text: str

class SummarizeResponse(BaseModel):
    summary: str
    extracted_facts: str
    concerning_flags: List[Dict[str, Any]]
    flags_parse_ok: bool
    category_summaries: Dict[str, str]

@app.post("/summarize", response_model=SummarizeResponse)
def summarize(req: SummarizeRequest):
    try:
        compact_text = req.policy_text.strip()
        if not compact_text:
            raise HTTPException(status_code=400, detail="No policy_text provided")
        summary, extracted_facts, concerning_flags, flags_parse_ok, category_summaries = summarize_text(compact_text)
        return {"summary": summary, "extracted_facts": extracted_facts, "concerning_flags": concerning_flags, "flags_parse_ok": flags_parse_ok, "category_summaries": category_summaries}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
def health():
    return {"status": "running", "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "none"}