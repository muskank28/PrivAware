"""
Integration entry point: runs the behavioral scan (automation/) and the
NLP policy scraping pipeline (nlp/) in parallel, then runs preprocessing,
classification, and summarization sequentially.

Behavioral (sync Playwright) and scraping (async Playwright via asyncio.run)
are fully independent -- separate browser instances, no shared state -- so
ThreadPoolExecutor is safe. Total time for the parallel block becomes
max(behavioral, scrape) instead of behavioral + scrape (~40s saving on
Wikipedia baseline).
"""

import time
import json
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

from automation.browser import scan_site
from automation.cookie_classifier import classify_all_cookies
from automation.network import classify_network_requests
from nlp.scraper import get_privacy_policy
from nlp.preprocessor import preprocess_policy_text
from nlp.classifier import classify_segments, ClassifierUnavailable
from nlp.summarizer import summarize_policy


def run_full_scan(url: str) -> dict:
    result = {
        "url": url,
        "behavioral": None,
        "policy": None,
        "summary_result": None,
        "timing": {},
    }

    # --- Phase 1+2: Behavioral scan + Policy scraping (parallel) ---
    print(f"\n{'='*60}")
    print(f"PHASE 1+2: Behavioral scan + Policy scraping (parallel)")
    print(f"{'='*60}")

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=2) as executor:
        behavioral_future = executor.submit(scan_site, url)
        scrape_future = executor.submit(get_privacy_policy, url)
        behavioral_result = behavioral_future.result()
        scrape_result = scrape_future.result()
    parallel_time = time.time() - t0

    # Enrich cookies and network requests with tracker metadata.
    # classify_all_cookies and classify_network_requests look up each domain
    # against DuckDuckGo Tracker Radar and add is_tracker, severity,
    # tracker_categories etc. Without this step the risk scorer receives
    # raw unclassified data and scores everything as 0.
    if not behavioral_result.get("error"):
        behavioral_result["cookies"] = classify_all_cookies(
            behavioral_result["cookies"], url
        )
        behavioral_result["network_requests"] = classify_network_requests(
            behavioral_result["network_requests"]
        )

    if behavioral_result.get("error"):
        print(f"  Behavioral scan error: {behavioral_result['error']}")
    else:
        print(f"  Cookies found: {len(behavioral_result['cookies'])}")
        print(f"  Network requests: {len(behavioral_result['network_requests'])}")
        print(f"  Permission prompts: {len(behavioral_result['permissions'])}")

    print(f"  Policy found via: {scrape_result['method']}")
    print(f"  Parallel block: {parallel_time:.1f}s")

    result["behavioral"] = behavioral_result
    result["timing"]["behavioral_and_scrape_seconds"] = round(parallel_time, 1)

    if not scrape_result["found"]:
        print(f"  No policy found: {scrape_result['error']}")
        timed_out = "timed out" in (scrape_result["error"] or "").lower()
        result["policy"] = {
            "found": False,
            "error": scrape_result["error"],
            "classified": [],
            "absence_reason": "scan_timed_out" if timed_out else "no_policy_found",
        }
        result["summary_result"] = {
            "summary": None,
            "extracted_facts": None,
            "concerning_flags": [],
            "flags_parse_ok": True,
            "category_summaries": {},
            "source": "none",
        }
        return result

    print(f"  Policy URL: {scrape_result['policy_url']}")

    # --- Phase 3: Preprocessing ---
    print(f"\n{'='*60}")
    print(f"PHASE 3: Preprocessing")
    print(f"{'='*60}")
    t0 = time.time()
    preprocess_result = preprocess_policy_text(scrape_result["policy_text"])
    preprocess_time = time.time() - t0
    print(f"  {preprocess_result['segment_count']} segments extracted ({preprocess_time:.1f}s)")
    result["timing"]["preprocess_seconds"] = round(preprocess_time, 1)

    # --- Phase 4: Classification ---
    print(f"\n{'='*60}")
    print(f"PHASE 4: Classification")
    print(f"{'='*60}")
    t0 = time.time()
    try:
        classified = classify_segments(preprocess_result["segments"])
    except ClassifierUnavailable as e:
        # Inference server down or erroring: report policy analysis as
        # unavailable (score becomes behavioral-only with a notice).
        print(f"  Classifier unavailable: {e}")
        result["policy"] = {
            "found": False,
            "error": "Policy analysis server unavailable",
            "classified": [],
            "absence_reason": "policy_analysis_unavailable",
        }
        result["summary_result"] = {
            "summary": None,
            "extracted_facts": None,
            "concerning_flags": [],
            "flags_parse_ok": True,
            "category_summaries": {},
            "source": "none",
        }
        return result
    classify_time = time.time() - t0
    print(f"  {len(classified)} segments classified ({classify_time:.1f}s)")
    result["timing"]["classify_seconds"] = round(classify_time, 1)

    result["policy"] = {
        "found": True,
        "method": scrape_result["method"],
        "policy_url": scrape_result["policy_url"],
        "segment_count": preprocess_result["segment_count"],
        "classified": classified,
    }

    # --- Phase 5: Summarization + stance-check ---
    print(f"\n{'='*60}")
    print(f"PHASE 5: Summarization + stance-check")
    print(f"{'='*60}")
    t0 = time.time()
    summary_result = summarize_policy(classified)
    summarize_time = time.time() - t0
    print(f"  Source: {summary_result['source']} ({summarize_time:.1f}s)")
    print(f"  Concerning flags: {len(summary_result['concerning_flags'])}")
    if summary_result['concerning_flags']:
        for flag in summary_result['concerning_flags']:
            print(f"    - [{flag['taxonomy_id']}] {flag['evidence'][:80]}")
    result["timing"]["summarize_seconds"] = round(summarize_time, 1)
    result["summary_result"] = summary_result

    total_time = sum(result["timing"].values())
    result["timing"]["total_seconds"] = round(total_time, 1)

    print(f"\n{'='*60}")
    print(f"TOTAL TIME: {total_time:.1f}s ({total_time/60:.1f} min)")
    print(f"{'='*60}")

    return result


if __name__ == "__main__":
    from risk_scorer import score_scan, PolicyAbsenceReason

    test_url = "https://wikipedia.org"
    result = run_full_scan(test_url)

    # --- Scoring ---
    print(f"\n{'='*60}")
    print(f"RISK SCORE")
    print(f"{'='*60}")

    absence_reason = None
    if not result["policy"]["found"]:
        absence_reason = PolicyAbsenceReason.NOT_FOUND

    score = score_scan(
        behavioral_data=result["behavioral"],
        policy_data=result["policy"],
        summary_result=result["summary_result"],
        absence_reason=absence_reason,
    )

    result["score"] = score

    print(f"  Final score:  {score['final_score']} / 100")
    print(f"  Risk band:    {score['risk_band']}")
    print(f"  Basis:        {score['basis']}")
    if score.get("user_notice"):
        print(f"  Notice:       {score['user_notice']}")
    print(f"\n  Breakdown:")
    print(f"    Behavioral: {score['breakdown']['behavioral']['score']}")
    for dim, s in score['breakdown']['behavioral']['dimension_scores'].items():
        count = score['breakdown']['behavioral']['dimension_signal_counts'][dim]
        print(f"      {dim}: {s} ({count} signals)")
    print(f"    Policy:     {score['breakdown']['policy']['score']}")
    print(f"      Absence flags:   {score['breakdown']['policy']['absence_flags']}")
    print(f"      Disclosed flags: {score['breakdown']['policy']['disclosed_flags']}")
    print(f"    Penalty:    {score['breakdown']['final_calculation']['penalty_applied']}")

    with open("output/full_scan_result.json", "w") as f:
        json.dump(result, f, indent=2)
    print(f"\nFull combined result saved to output/full_scan_result.json")