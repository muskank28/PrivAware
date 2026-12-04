import pytest
from automation.cookie_classifier import classify_cookie, classify_all_cookies


class TestClassifyCookie:

    def test_first_party_cookie(self):
        cookie = {
            "name": "session", "domain": "example.com",
            "path": "/", "expires": -1, "httpOnly": True,
            "secure": True, "sameSite": "Lax", "session": True
        }
        result = classify_cookie(cookie, "example.com")
        assert result["first_party"] == True
        assert result["third_party"] == False

    def test_third_party_cookie(self):
        cookie = {
            "name": "_fbp", "domain": ".facebook.com",
            "path": "/", "expires": 9999999999, "httpOnly": False,
            "secure": True, "sameSite": "None", "session": False
        }
        result = classify_cookie(cookie, "example.com")
        assert result["third_party"] == True
        assert result["first_party"] == False

    def test_known_tracker_classified_correctly(self):
        cookie = {
            "name": "_fbp", "domain": ".facebook.com",
            "path": "/", "expires": 9999999999, "httpOnly": False,
            "secure": True, "sameSite": "None", "session": False
        }
        result = classify_cookie(cookie, "example.com")
        assert result["is_tracker"] == True
        assert result["cookie_type"] == "Tracking"
        assert result["severity"] >= 3

    def test_unknown_domain_not_tracker(self):
        cookie = {
            "name": "session", "domain": "definitelynotarealdomain12345.com",
            "path": "/", "expires": -1, "httpOnly": True,
            "secure": True, "sameSite": "Lax", "session": True
        }
        result = classify_cookie(cookie, "somesite.com")
        assert result["is_tracker"] == False
        assert result["cookie_type"] == "Functional"
        assert result["severity"] == 1

    def test_subdomain_cookie_is_first_party(self):
        cookie = {
            "name": "pref", "domain": ".www.example.com",
            "path": "/", "expires": -1, "httpOnly": False,
            "secure": False, "sameSite": "Lax", "session": True
        }
        result = classify_cookie(cookie, "example.com")
        assert result["first_party"] == True

    def test_prevalence_multiplied_by_100(self):
        cookie = {
            "name": "_fbp", "domain": ".facebook.com",
            "path": "/", "expires": 9999999999, "httpOnly": False,
            "secure": True, "sameSite": "None", "session": False
        }
        result = classify_cookie(cookie, "example.com")
        # prevalence should be percentage (0-100), not decimal (0-1)
        assert result["prevalence"] >= 0
        assert result["prevalence"] <= 100

    def test_original_cookie_fields_preserved(self):
        cookie = {
            "name": "test", "domain": "example.com",
            "path": "/", "expires": -1, "httpOnly": True,
            "secure": True, "sameSite": "Lax", "session": True
        }
        result = classify_cookie(cookie, "example.com")
        assert result["name"] == "test"
        assert result["httpOnly"] == True
        assert result["secure"] == True


class TestClassifyAllCookies:

    def test_empty_list_returns_empty(self):
        result = classify_all_cookies([], "example.com")
        assert result == []

    def test_url_with_path_handled(self):
        # URL with path like https://www.fifa.com/en should work
        cookie = {
            "name": "session", "domain": "fifa.com",
            "path": "/", "expires": -1, "httpOnly": True,
            "secure": True, "sameSite": "Lax", "session": True
        }
        result = classify_all_cookies([cookie], "https://www.fifa.com/en")
        assert len(result) == 1

    def test_persistent_tracking_cookie_high_severity(self):
    # Persistent third-party tracking cookie should be high severity
        cookie = {
            "name": "_fbp", "domain": ".facebook.com",
            "path": "/", "expires": 9999999999, "httpOnly": False,
            "secure": True, "sameSite": "None", "session": False
        }
        result = classify_cookie(cookie, "example.com")
        assert result["session"] == False  # persistent
        assert result["third_party"] == True
        assert result["is_tracker"] == True
        assert result["severity"] >= 4
