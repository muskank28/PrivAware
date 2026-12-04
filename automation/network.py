from urllib.parse import urlparse
from automation.utils import load_tracker_data, calculate_severity

def extract_domain(url: str) -> str:
    try:
        return urlparse(url).netloc.lower()
    except:
        return ""

def is_third_party(request_domain: str, site_domain: str) -> bool:
    return not (
        request_domain == site_domain or
        request_domain.endswith("." + site_domain) or
        site_domain.endswith("." + request_domain)
    )

def capture_network_requests(page, site_url: str) -> list:
    requests_log = []
    site_domain = extract_domain(site_url)

    def handle_request(request):
        request_domain = extract_domain(request.url)
        if not request_domain:
            return
        if not is_third_party(request_domain, site_domain):
            return
        requests_log.append({
            "url": request.url,
            "domain": request_domain,
            "resource_type": request.resource_type,
        })

    page.on("request", handle_request)
    return requests_log

def classify_network_requests(requests_log: list) -> list:
    seen_domains = set()
    classified = []

    for request in requests_log:
        domain = request["domain"]

        if domain in seen_domains:
            continue
        seen_domains.add(domain)

        tracker_data = load_tracker_data(domain)
        is_tracker = tracker_data is not None

        owner = "Unknown"
        categories = []
        prevalence = 0
        fingerprinting = 0

        if tracker_data:
            owner = tracker_data.get("owner", {}).get("name", "Unknown")
            categories = tracker_data.get("categories", [])
            prevalence = tracker_data.get("prevalence", 0)
            fingerprinting = tracker_data.get("fingerprinting", 0)

        severity = calculate_severity(tracker_data)

        classified.append({
            "domain": domain,
            "resource_type": request["resource_type"],
            "is_tracker": is_tracker,
            "tracker_owner": owner,
            "tracker_categories": categories,
            "prevalence": round(prevalence * 100, 2),
            "fingerprinting": fingerprinting,
            "severity": severity,
        })

    return classified