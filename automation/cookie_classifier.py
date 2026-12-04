from automation.utils import load_tracker_data, calculate_severity

# Categories from DuckDuckGo Tracker Radar that mean "this domain is in the
# business of tracking/advertising". If a site's OWN domain has one of these,
# its first-party cookies still count as trackers (e.g. instagram.com ->
# Facebook, Inc. -> Ad Motivated Tracking). If the domain has none of these
# (e.g. bbc.com has no categories, wikipedia.org is "Non-Tracking"), its own
# cookies are treated as normal site cookies, not trackers.
AD_TRACKING_CATEGORIES = {
    "Ad Motivated Tracking",
    "Advertising",
    "Action Pixels",
    "Audience Measurement",
    "Fingerprinting",
}


def classify_cookie(cookie: dict, site_domain: str) -> dict:
    cookie_domain = cookie["domain"].lstrip(".")
    site_domain_clean = site_domain.lstrip(".")

    is_third_party = not (
        cookie_domain == site_domain_clean or
        cookie_domain.endswith("." + site_domain_clean) or
        site_domain_clean.endswith("." + cookie_domain)
    )

    tracker_data = load_tracker_data(cookie_domain)
    in_radar = tracker_data is not None
    radar_categories = set(tracker_data.get("categories", [])) if in_radar else set()

    # A cookie counts as a tracker if its domain is in Tracker Radar AND either:
    #   - it is a third-party cookie, or
    #   - it is first-party but the domain itself is an ad/tracking domain
    is_tracker = in_radar and (
        is_third_party or bool(radar_categories & AD_TRACKING_CATEGORIES)
    )

    severity = calculate_severity(tracker_data if is_tracker else None)

    owner = "Unknown"
    categories = []
    prevalence = 0
    fingerprinting = 0

    if is_tracker:
        owner = tracker_data.get("owner", {}).get("name", "Unknown")
        categories = tracker_data.get("categories", [])
        prevalence = tracker_data.get("prevalence", 0)
        fingerprinting = tracker_data.get("fingerprinting", 0)

    return {
        **cookie,
        "first_party": not is_third_party,
        "third_party": is_third_party,
        "is_tracker": is_tracker,
        "tracker_owner": owner,
        "tracker_categories": categories,
        "prevalence": round(prevalence * 100, 2),
        "fingerprinting": fingerprinting,
        "severity": severity,
        "cookie_type": "Tracking" if is_tracker else "Functional"
    }


def classify_all_cookies(cookies: list, site_url: str) -> list:
    site_domain = site_url.replace("https://", "").replace("http://", "").split("/")[0]
    return [classify_cookie(c, site_domain) for c in cookies]