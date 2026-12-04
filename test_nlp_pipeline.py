import time
from nlp.scraper import get_privacy_policy
from nlp.preprocessor import preprocess_policy_text
from nlp.classifier import classify_segments
import json


def run_nlp_pipeline(url: str) -> dict:
    print(f"\n[1/3] Scraping privacy policy from: {url}")
    t0 = time.time()
    scrape_result = get_privacy_policy(url)
    scrape_time = time.time() - t0

    if not scrape_result["found"]:
        print(f"  No policy found: {scrape_result['error']}")
        return {
            "url": url,
            "policy_found": False,
            "policy_url": None,
            "segments": [],
            "classified": [],
            "error": scrape_result["error"],
        }

    print(f"  Found via: {scrape_result['method']} ({scrape_time:.1f}s)")
    print(f"  Policy URL: {scrape_result['policy_url']}")

    print(f"\n[2/3] Preprocessing text...")
    t0 = time.time()
    preprocess_result = preprocess_policy_text(scrape_result["policy_text"])
    preprocess_time = time.time() - t0
    print(f"  {preprocess_result['segment_count']} segments extracted ({preprocess_time:.1f}s)")

    print(f"\n[3/3] Classifying segments...")
    t0 = time.time()
    classified = classify_segments(preprocess_result["segments"])
    classify_time = time.time() - t0
    print(f"  {len(classified)} segments classified ({classify_time:.1f}s)")

    total_time = scrape_time + preprocess_time + classify_time
    print(f"\n  TOTAL PIPELINE TIME: {total_time:.1f}s ({total_time/60:.1f} min)")
    if classified:
        print(f"  Avg time per segment: {classify_time/len(classified):.2f}s")

    return {
        "url": url,
        "policy_found": True,
        "policy_url": scrape_result["policy_url"],
        "method": scrape_result["method"],
        "segment_count": preprocess_result["segment_count"],
        "classified": classified,
        "timing": {
            "scrape_seconds": round(scrape_time, 1),
            "preprocess_seconds": round(preprocess_time, 1),
            "classify_seconds": round(classify_time, 1),
            "total_seconds": round(total_time, 1),
        },
    }


if __name__ == "__main__":
    test_url = "https://www.bbc.com/"

    result = run_nlp_pipeline(test_url)

    print(f"\n{'='*50}")
    print(f"Policy found: {result['policy_found']}")
    print(f"Total segments: {result.get('segment_count', 0)}")

    summary_result = None

    if result["classified"]:
        print(f"\nFirst 3 classified segments:")
        for item in result["classified"][:3]:
            print(f"\n  Text: {item['text'][:80]}...")
            print(f"  Labels: {item['labels']}")

        from nlp.summarizer import summarize_policy

        summary_result = summarize_policy(result["classified"])
        print(f"\n{'='*50}")
        print(f"SUMMARY ({summary_result['source']}):")
        print(summary_result['summary'])
        print(f"\nEXTRACTED FACTS:")
        print(summary_result['extracted_facts'])


        print(f"\nCONCERNING FLAGS ({len(summary_result['concerning_flags'])}):")
        if summary_result['concerning_flags']:
            for flag in summary_result['concerning_flags']:
                print(f"  - [{flag['taxonomy_id']}] {flag['evidence']}")
        else:
            print("  (none)")
        print(f"\nflags_parse_ok: {summary_result['flags_parse_ok']}")


    result["summary_result"] = summary_result

    output_path = "output/nlp_pipeline_test_output.json"
    with open(output_path, "w") as f:
        json.dump(result, f, indent=2)
    print(f"\nFull output saved to {output_path}")