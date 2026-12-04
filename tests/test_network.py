import pytest
from automation.network import extract_domain, is_third_party, classify_network_requests


class TestExtractDomain:

    def test_basic_url(self):
        assert extract_domain("https://www.google.com/path") == "www.google.com"

    def test_url_with_port(self):
        assert extract_domain("https://example.com:8080/path") == "example.com:8080"

    def test_invalid_url_returns_empty(self):
        assert extract_domain("notaurl") == ""

    def test_empty_string_returns_empty(self):
        assert extract_domain("") == ""


class TestIsThirdParty:

    def test_same_domain_is_first_party(self):
        assert is_third_party("example.com", "example.com") == False

    def test_subdomain_is_first_party(self):
        assert is_third_party("cdn.example.com", "example.com") == False

    def test_different_domain_is_third_party(self):
        assert is_third_party("google.com", "example.com") == True

    def test_similar_domain_is_third_party(self):
        # notexample.com should not match example.com
        assert is_third_party("notexample.com", "example.com") == True


class TestClassifyNetworkRequests:

    def test_empty_list_returns_empty(self):
        result = classify_network_requests([])
        assert result == []

    def test_deduplication(self):
        # Same domain appearing twice should only produce one entry
        requests = [
            {"domain": "google.com", "resource_type": "script"},
            {"domain": "google.com", "resource_type": "image"},
        ]
        result = classify_network_requests(requests)
        assert len(result) == 1

    def test_known_tracker_detected(self):
        requests = [{"domain": "doubleclick.net", "resource_type": "script"}]
        result = classify_network_requests(requests)
        assert result[0]["is_tracker"] == True
        assert result[0]["severity"] >= 3

    def test_unknown_domain_not_tracker(self):
        requests = [{"domain": "definitelynotarealdomain12345.com", "resource_type": "script"}]
        result = classify_network_requests(requests)
        assert result[0]["is_tracker"] == False
        assert result[0]["severity"] == 1

    def test_output_has_required_fields(self):
        requests = [{"domain": "google.com", "resource_type": "script"}]
        result = classify_network_requests(requests)
        required_fields = ["domain", "resource_type", "is_tracker",
                          "tracker_owner", "tracker_categories",
                          "prevalence", "fingerprinting", "severity"]
        for field in required_fields:
            assert field in result[0]

    def test_subdomain_request_classified_correctly(self):
    # websdk.appsflyer.com should resolve to appsflyer.com and be detected as tracker
        requests = [{"domain": "websdk.appsflyer.com", "resource_type": "script"}]
        result = classify_network_requests(requests)
        assert result[0]["is_tracker"] == True
        assert result[0]["severity"] >= 3
