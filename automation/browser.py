from playwright.sync_api import sync_playwright
from automation.network import capture_network_requests
from automation.permissions import inject_permission_hooks, collect_permission_results

BLOCK_PHRASES = (
    "we suspect that you",
    "you have been blocked",
    "access denied",
    "verify you are human",
    "unusual traffic",
    "blocked by network security",
)


def dismiss_consent_popup(page) -> bool:
    """
    Attempts to dismiss cookie consent popup.
    Currently handles OneTrust (750,000+ sites).
    Returns True if dismissed, False if no popup found.
    """
    selectors = [
        "#onetrust-reject-all-handler",      # OneTrust - Reject All (confirmed)
        "button[id*='reject']",               # Generic fallback
        "button[id*='decline']",              # Generic fallback
        "button[class*='reject']",            # Generic fallback
    ]

    for selector in selectors:
        try:
            button = page.query_selector(selector)
            if button and button.is_visible():
                button.click()
                page.wait_for_timeout(1500)
                print(f"Consent popup dismissed via: {selector}")
                return True
        except Exception:
            continue

    return False


def looks_blocked(page) -> bool:
    """
    Detects bot-block pages: known titles, known block phrases in any frame
    (block pages often render inside an iframe), or a page with almost no
    text and no links (nothing real rendered).
    """
    try:
        title = page.title().lower()
    except Exception:
        title = ""
    if any(t in title for t in ("attention required", "just a moment", "access denied")):
        return True

    texts = []
    for frame in page.frames:
        try:
            texts.append(frame.inner_text("body", timeout=2000))
        except Exception:
            continue
    combined = " ".join(texts).lower()
    if any(p in combined for p in BLOCK_PHRASES):
        return True

    try:
        link_count = page.locator("a").count()
    except Exception:
        link_count = 0
    return len(combined.strip()) < 100 and link_count == 0


def scan_site(url: str) -> dict:
    """
    Single browser session capturing cookies, network requests,
    and permission API calls.
    Returns dict with all behavioral data.

    On failure returns a dict with an "error" key:
      - "Page load failed"         -> the page could not be loaded in time
      - "Bot detection triggered"  -> the site served a block page
    """
    cookies_data = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context()
        page = context.new_page()

        # Register listeners and hooks BEFORE navigation
        requests_log = capture_network_requests(page, url)
        inject_permission_hooks(page)

        print(f"Visiting: {url}")
        try:
            page.goto(url, wait_until="domcontentloaded", timeout=30000)
        except Exception as e:
            print(f"Warning: {e}")
            browser.close()
            return {
                "error": "Page load failed",
                "cookies": [],
                "network_requests": [],
                "permissions": []
            }

        # Wait for network to settle (capped at 15s), then a short grace
        # period for late-firing trackers. Ad-heavy sites may never go idle,
        # so the timeout is the cap.
        try:
            page.wait_for_load_state("networkidle", timeout=15000)
        except Exception:
            pass
        page.wait_for_timeout(3000)

        dismiss_consent_popup(page)

        # Bot detection check
        if looks_blocked(page):
            browser.close()
            return {
                "error": "Bot detection triggered",
                "cookies": [],
                "network_requests": [],
                "permissions": []
            }

        cookies = context.cookies()
        for cookie in cookies:
            cookies_data.append({
                "name": cookie["name"],
                "domain": cookie["domain"],
                "path": cookie["path"],
                "expires": cookie["expires"] if cookie["expires"] != float('inf') else -1,
                "httpOnly": cookie["httpOnly"],
                "secure": cookie["secure"],
                "sameSite": cookie.get("sameSite", "None"),
                "session": cookie["expires"] == -1
            })

        # Collect permission results after page has fully loaded
        permissions = collect_permission_results(page)

        browser.close()

    return {
        "cookies": cookies_data,
        "network_requests": requests_log,
        "permissions": permissions
    }