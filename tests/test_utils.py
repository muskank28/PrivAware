import pytest
from automation.utils import calculate_severity, load_tracker_data

class TestCalculateSeverity:

    def test_no_tracker_data_returns_1(self):
        assert calculate_severity(None) == 1

    def test_empty_categories_known_tracker_returns_2(self):
        # Known tracker but no categories = base severity 2
        assert calculate_severity({"categories": [], "fingerprinting": 0}) == 2

    def test_cdn_category_no_fingerprint_boost(self):
        # CDN domains should not get fingerprinting boost
        data = {"categories": ["CDN", "Analytics"], "fingerprinting": 2}
        # Analytics = 3, CDN present so no boost, final = 3
        assert calculate_severity(data) == 3

    def test_high_severity_category(self):
        data = {"categories": ["Malware"], "fingerprinting": 0}
        assert calculate_severity(data) == 5

    def test_fingerprint_boost_applied_for_non_cdn(self):
        data = {"categories": ["Analytics"], "fingerprinting": 2}
        # Analytics = 3, boost +1, final = 4
        assert calculate_severity(data) == 4

    def test_fingerprint_boost_capped_at_5(self):
        data = {"categories": ["Ad Motivated Tracking"], "fingerprinting": 3}
        # Ad Motivated Tracking = 4, boost +2 = 6, capped at 5
        assert calculate_severity(data) == 5

    def test_multiple_categories_takes_highest(self):
        data = {"categories": ["CDN", "Advertising", "Analytics"], "fingerprinting": 0}
        # Highest is Advertising = 3, CDN suppresses boost
        assert calculate_severity(data) == 3


class TestLoadTrackerData:

    def test_known_root_domain(self):
        # google.com should exist in tracker radar
        result = load_tracker_data("google.com")
        assert result is not None

    def test_subdomain_resolves_to_root(self):
        # assets.adobedtm.com should resolve to adobedtm.com
        result = load_tracker_data("assets.adobedtm.com")
        assert result is not None

    def test_unknown_domain_returns_none(self):
        result = load_tracker_data("definitelynotarealdomain12345.com")
        assert result is None

    def test_cdn_subdomain_cloudflare(self):
        # cdnjs.cloudflare.com should still resolve to cloudflare.com
        # (CDN boost suppression happens in calculate_severity, not here)
        result = load_tracker_data("cdnjs.cloudflare.com")
        assert result is not None
    def test_cdn_subdomain_severity_not_inflated(self):
        data = load_tracker_data("cdnjs.cloudflare.com")
        assert data is not None
        severity = calculate_severity(data)
        assert severity <= 3

    def test_gstatic_severity_not_inflated(self):
        data = load_tracker_data("www.gstatic.com")
        assert data is not None
        severity = calculate_severity(data)
        assert severity <= 2

    def test_subdomain_resolves_to_correct_root(self):
        result = load_tracker_data("assets.adobedtm.com")
        assert result is not None
        assert result["domain"] == "adobedtm.com"

    def test_empty_string_returns_none(self):
        assert load_tracker_data("") is None

    def test_deeply_nested_subdomain(self):
        result = load_tracker_data("a.b.google.com")
        assert result is not None

    def test_non_tracker_subdomain_still_loads_root_data(self):
        result = load_tracker_data("fonts.gstatic.com")
        assert result is not None
        assert result["domain"] == "gstatic.com"
