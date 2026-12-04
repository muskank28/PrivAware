import pytest
from nlp.preprocessor import preprocess_policy_text, _clean_text, _split_into_segments


class TestCleanText:

    def test_collapses_excess_blank_lines(self):
        text = "Line one\n\n\n\n\nLine two"
        result = _clean_text(text)
        # three-or-more consecutive newlines should collapse to two
        assert "\n\n\n" not in result

    def test_collapses_repeated_spaces_and_tabs(self):
        text = "This   has    extra      spaces and a tab\there too"
        result = _clean_text(text)
        assert "   " not in result

    def test_drops_lines_that_are_only_digits_dots_dashes(self):
        # page numbers / separators like "- 4 -" or "...." should be dropped
        text = "This is a real policy sentence about data collection here.\n- 4 -\nAnother real sentence about retention periods follows here."
        result = _clean_text(text)
        assert "- 4 -" not in result

    def test_drops_short_lines_under_20_chars(self):
        text = "This is a real policy sentence about data collection here.\nPrivacy Policy\nAnother real sentence about retention periods follows here."
        result = _clean_text(text)
        # "Privacy Policy" is 14 chars, should be dropped by the >20 filter
        assert "Privacy Policy" not in result

    def test_keeps_substantive_lines_over_20_chars(self):
        text = "We collect your email address and name when you register for our service."
        result = _clean_text(text)
        assert "We collect your email address" in result

    def test_empty_input_returns_empty_string(self):
        assert _clean_text("") == ""


class TestSplitIntoSegments:

    def test_splits_multiple_sentences(self):
        text = "We collect your email address when you sign up for an account. We also collect your IP address for security purposes."
        segments = _split_into_segments(text)
        assert len(segments) == 2

    def test_drops_segments_under_30_chars(self):
        # "Privacy Policy" type short fragments should not survive
        text = "Privacy Policy. We collect your email address and name when you register for our service."
        segments = _split_into_segments(text)
        assert all(len(s) > 30 for s in segments)

    def test_keeps_segments_over_30_chars(self):
        text = "We retain your personal data for 30 days after account deletion."
        segments = _split_into_segments(text)
        assert len(segments) == 1
        assert "30 days after account deletion" in segments[0]

    def test_empty_input_returns_empty_list(self):
        assert _split_into_segments("") == []

    def test_strips_whitespace_from_segments(self):
        text = "  We collect your email address and name when you register for our service.  "
        segments = _split_into_segments(text)
        assert segments[0] == segments[0].strip()


class TestPreprocessPolicyText:

    def test_empty_string_returns_zero_segments(self):
        result = preprocess_policy_text("")
        assert result["segment_count"] == 0
        assert result["segments"] == []
        assert result["cleaned_text"] == ""

    def test_none_input_handled_safely(self):
        # raw_text could be None if scraping failed upstream
        result = preprocess_policy_text(None)
        assert result["segment_count"] == 0
        assert result["segments"] == []

    def test_whitespace_only_input_returns_zero_segments(self):
        result = preprocess_policy_text("   \n\n   ")
        assert result["segment_count"] == 0

    def test_realistic_policy_text_produces_segments(self):
        text = (
            "Privacy Policy\n\n"
            "We collect your email address and name when you register for our service. "
            "We retain this data for 90 days after account deletion. "
            "You can opt out of marketing emails at any time by visiting your account settings."
        )
        result = preprocess_policy_text(text)
        assert result["segment_count"] == 3
        assert result["segment_count"] == len(result["segments"])

    def test_segment_count_matches_segments_length(self):
        text = "We collect your email address when you sign up. We also process payment information for purchases."
        result = preprocess_policy_text(text)
        assert result["segment_count"] == len(result["segments"])

    def test_short_header_only_text_returns_zero_segments(self):
        # Realistic case: a page that's just titles/headers, no real policy body
        # (this is what the scraper grabbing a wrong/hub page would look like)
        text = "Privacy Policy\nLast Updated: March 1, 2025\nContact Us"
        result = preprocess_policy_text(text)
        assert result["segment_count"] == 0