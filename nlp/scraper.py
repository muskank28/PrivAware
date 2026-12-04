import asyncio
import re
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout

PRIVACY_URL_PATTERNS = [
    "/privacy",
    "/privacy-policy",
    "/privacy_policy",
    "/legal/privacy",
    "/legal/privacy-policy",
    "/policies/privacy",
    "/about/privacy",
]

CONSENT_SELECTORS = [
    "button[id*='accept']",
    "button[class*='accept']",
    "button[id*='agree']",
    "button[class*='agree']",
    "button[id*='close']",
    "button[id*='dismiss']",
    "button[class*='dismiss']",
    "[aria-label*='Accept']",
    "[aria-label*='Close']",
]

# A page with less text than this is probably a landing/overview page, so we
# look for a fuller policy page linked from it. (Starting value, tunable.)
SHORT_PAGE_CHARS = 5000
MAX_DEEPER_CANDIDATES = 4

# Link texts that mean "this is the policy", in priority order.
EXACT_POLICY_LINK_TEXTS = [
    r"^privacy policy$",
    r"^privacy notice$",
    r"^privacy statement$",
    r"^privacy$",
]


async def _dismiss_consent_popup(page):
    for selector in CONSENT_SELECTORS:
        try:
            btn = page.locator(selector).first
            if await btn.is_visible(timeout=1500):
                await btn.click()
                await page.wait_for_timeout(800)
                return True
        except Exception:
            continue
    return False


async def _find_privacy_link_in_footer(page):
    try:
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        await page.wait_for_timeout(1500)
        links = await page.eval_on_selector_all(
            "a",
            """elements => elements
                .filter(el => /privacy/i.test(el.innerText || el.textContent))
                .map(el => ({ text: (el.innerText || el.textContent).trim(), href: el.href }))
            """
        )
        links = [l for l in links if l["href"] and l["href"].startswith("http")]
        if not links:
            return None

        # Prefer an exact/near-exact "Privacy Policy" match over broader
        # matches like "Privacy Center", "Safety & Privacy", etc. -- those
        # are usually marketing/help hubs, not the actual legal document.
        exact_patterns = [
            r"^privacy policy$",
            r"^privacy notice$",
            r"^privacy statement$",
        ]
        for pattern in exact_patterns:
            for link in links:
                if re.fullmatch(pattern, link["text"].strip(), re.IGNORECASE):
                    return link["href"]

        # No exact match found -- fall back to the first loose match,
        # same behavior as before.
        return links[0]["href"]
    except Exception:
        return None


async def _find_policy_link_candidates(page):
    """
    Returns up to MAX_DEEPER_CANDIDATES hrefs whose link text exactly looks
    like a policy link. Must be called BEFORE _extract_text_from_page, which
    deletes nav/header/footer elements from the DOM.
    """
    try:
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        await page.wait_for_timeout(1000)
        links = await page.eval_on_selector_all(
            "a",
            """elements => elements.map(el => ({
                text: (el.innerText || el.textContent || '').trim(),
                href: el.href
            }))"""
        )
    except Exception:
        return []

    links = [l for l in links if l["href"] and l["href"].startswith("http")]
    ordered = []
    seen = set()
    for pattern in EXACT_POLICY_LINK_TEXTS:
        for link in links:
            href = link["href"].split("#")[0]
            if href in seen:
                continue
            if re.fullmatch(pattern, link["text"], re.IGNORECASE):
                seen.add(href)
                ordered.append(href)
    return ordered[:MAX_DEEPER_CANDIDATES]


async def _try_fallback_urls(base_url, page):
    match = re.match(r"(https?://[^/]+)", base_url)
    if not match:
        return None, None
    domain = match.group(1)
    for pattern in PRIVACY_URL_PATTERNS:
        url = domain + pattern
        try:
            response = await page.goto(url, timeout=8000, wait_until="domcontentloaded")
            if response and response.status == 200:
                text = await page.inner_text("body")
                if len(text) > 500 and re.search(r"privacy|data|collect", text, re.IGNORECASE):
                    return url, text
        except Exception:
            continue
    return None, None


async def _extract_text_from_page(page):
    try:
        text = await page.evaluate("""() => {
            const remove = ['nav', 'header', 'footer', 'script', 'style', 'noscript'];
            remove.forEach(tag => {
                document.querySelectorAll(tag).forEach(el => el.remove());
            });
            return document.body.innerText;
        }""")
        return text.strip()
    except Exception:
        return ""


async def _load_policy_page(page, url):
    """
    Loads a candidate policy page. Collects policy-link candidates first
    (before text extraction mutates the DOM), then extracts the text.
    Returns (text, candidates).
    """
    await page.goto(url, wait_until="domcontentloaded", timeout=15000)
    await page.wait_for_timeout(3000)  # redirects/JS may still be settling
    candidates = await _find_policy_link_candidates(page)
    text = await _extract_text_from_page(page)
    return text, candidates


async def _prefer_fuller_policy(page, url, text, candidates, max_hops=2):
    """
    If the page we landed on is short (likely a landing/overview page),
    follow its exact-match policy links, up to max_hops levels deep, and
    keep whichever page has the most text. Otherwise keep the page we have.
    """
    best_url, best_text = url, text or ""
    if len(best_text) >= SHORT_PAGE_CHARS:
        return best_url, best_text

    visited = {url.rstrip("/")}
    frontier = list(candidates)

    for _ in range(max_hops):
        next_frontier = []
        for href in frontier:
            key = href.rstrip("/")
            if key in visited:
                continue
            visited.add(key)
            try:
                deeper_text, deeper_candidates = await _load_policy_page(page, href)
            except Exception:
                continue
            if deeper_text and len(deeper_text) > len(best_text):
                best_url, best_text = href, deeper_text
            next_frontier.extend(deeper_candidates)
        if len(best_text) >= SHORT_PAGE_CHARS:
            break
        frontier = next_frontier

    return best_url, best_text

async def scrape_privacy_policy(url: str) -> dict:
    result = {
        "policy_url": None,
        "policy_text": None,
        "found": False,
        "method": "not_found",
        "error": None,
    }

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            context = await browser.new_context(
                user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                           "AppleWebKit/537.36 (KHTML, like Gecko) "
                           "Chrome/120.0.0.0 Safari/537.36"
            )
            page = await context.new_page()
            page.set_default_timeout(15000)

            try:
                await page.goto(url, wait_until="domcontentloaded", timeout=20000)
            except PlaywrightTimeout:
                result["error"] = "Homepage timed out"
                await browser.close()
                return result

            await page.wait_for_timeout(3000)

            await _dismiss_consent_popup(page)
            privacy_url = await _find_privacy_link_in_footer(page)

            if privacy_url:
                try:
                    text, candidates = await _load_policy_page(page, privacy_url)
                    if text and len(text) > 300:
                        final_url, final_text = await _prefer_fuller_policy(
                            page, privacy_url, text, candidates
                        )
                        result["policy_url"] = final_url
                        result["policy_text"] = final_text
                        result["found"] = True
                        result["method"] = "footer_link"
                        await browser.close()
                        return result
                except Exception:
                    pass

            fallback_url, fallback_text = await _try_fallback_urls(url, page)
            if fallback_url and fallback_text:
                # Collect links while the page is untouched, then prefer a
                # fuller policy page if this one looks like a landing page.
                candidates = await _find_policy_link_candidates(page)
                final_url, final_text = await _prefer_fuller_policy(
                    page, fallback_url, fallback_text, candidates
                )
                result["policy_url"] = final_url
                result["policy_text"] = final_text
                result["found"] = True
                result["method"] = "fallback_url"
                await browser.close()
                return result

            result["error"] = "No privacy policy found"
            await browser.close()
            return result

    except Exception as e:
        result["error"] = str(e)
        return result


def get_privacy_policy(url: str) -> dict:
    return asyncio.run(scrape_privacy_policy(url))