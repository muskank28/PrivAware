import json
import os

TRACKER_RADAR_PATH = os.path.join("data", "tracker-radar", "domains", "US")

SEVERITY_MAP = {
    # Severity 5 - Malicious or extremely invasive
    "Malware": 5,
    "Unknown High Risk Behavior": 5,
    "Ad Fraud": 5,
    "Session Replay": 5,
    # Severity 4 - Cross-site tracking, hidden ownership
    "Ad Motivated Tracking": 4,
    "Obscure Ownership": 4,
    "Action Pixels": 4,
    # Severity 3 - Common tracking
    "Advertising": 3,
    "Analytics": 3,
    "Audience Measurement": 3,
    "Third-Party Analytics Marketing": 3,
    "Social Network": 3,
    "Social - Share": 3,
    "Social - Comment": 3,
    # Severity 2 - Some data collection, lower risk
    "Federated Login": 2,
    "Tag Manager": 2,
    "Embedded Content": 2,
    "SSO": 2,
    "Consent Management Platform": 2,
    "Badge": 2,
    "Support Chat Widget": 2,
    # Severity 1 - Minimal/no tracking
    "CDN": 1,
    "Non-Tracking": 1,
    "Fraud Prevention": 1,
    "Online Payment": 1,
}

def load_tracker_data(domain: str) -> dict:
    clean_domain = domain.lstrip(".")
    
    # progressively stripping subdomains until we find a match
    # e.g. assets.adobedtm.com -> adobedtm.com -> com (stop at 2 parts)
    parts = clean_domain.split(".")
    while len(parts) >= 2:
        candidate = ".".join(parts)
        filepath = os.path.join(TRACKER_RADAR_PATH, f"{candidate}.json")
        if os.path.exists(filepath):
            with open(filepath, "r", encoding="utf-8") as f:
                return json.load(f)
        parts = parts[1:]  
    
    return None

def calculate_severity(tracker_data: dict) -> int:
    if not tracker_data:
        return 1

    categories = tracker_data.get("categories", [])
    fingerprinting = tracker_data.get("fingerprinting", 0)

    category_severity = 1
    for cat in categories:
        if cat in SEVERITY_MAP:
            category_severity = max(category_severity, SEVERITY_MAP[cat])
        else:
            category_severity = max(category_severity, 2)  # unknown category = at least suspicious

    if not categories and tracker_data is not None:
        category_severity = 2

    if "CDN" in categories:
        fingerprint_boost = 0
    elif fingerprinting >= 3:
        fingerprint_boost = 2
    elif fingerprinting == 2:
        fingerprint_boost = 1
    else:
        fingerprint_boost = 0

    return min(5, category_severity + fingerprint_boost)