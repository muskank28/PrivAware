"""
main.py — PrivAware FastAPI backend
Lives at api/main.py

Endpoints:
  POST /scan          full scan, blocks until done (used by the website)
  POST /scan_summary  starts a scan in the background, or returns cached result
  GET  /scan_summary  poll for progress (used by the Chrome extension)
  GET  /health

Run from project root:
    python -m uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
(Run ONE process only — background jobs are kept in memory.)

Security:
- URL validation: only http/https, blocks private IP ranges
- Rate limiting: 10 scans per IP per hour via slowapi
- CORS: restricted to FRONTEND_ORIGIN env variable
- No internal error details exposed to client
- All config via environment variables
"""

import os
import sys
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
from starlette.concurrency import run_in_threadpool
import ipaddress
import re

from dotenv import load_dotenv
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

# Add project root to path so we can import run_full_scan and risk_scorer
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from run_full_scan import run_full_scan
from risk_scorer import score_scan, PolicyAbsenceReason
from api.cache import init_cache, get_cached_result, store_result
from api.serializer import serialize_scan_result
from api.models import ScanResult, ScanStatus

load_dotenv()

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
RATE_LIMIT      = os.getenv("RATE_LIMIT", "10/hour")

# Private IP ranges to block — prevents SSRF attacks
BLOCKED_HOSTS = {
    "localhost",
    "127.0.0.1",
    "0.0.0.0",
}

BLOCKED_PREFIXES = (
    "192.168.",
    "10.",
    "172.16.",
    "172.17.",
    "172.18.",
    "172.19.",
    "172.20.",
    "172.21.",
    "172.22.",
    "172.23.",
    "172.24.",
    "172.25.",
    "172.26.",
    "172.27.",
    "172.28.",
    "172.29.",
    "172.30.",
    "172.31.",
)

# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------

limiter = Limiter(key_func=get_remote_address)

app = FastAPI(
    title="PrivAware API",
    description="AI-based web privacy risk scanner",
    version="1.0.0",
    # Disable docs in production by setting DISABLE_DOCS=true in .env
    docs_url=None if os.getenv("DISABLE_DOCS") == "true" else "/docs",
    redoc_url=None,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"],
)

# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------

@app.on_event("startup")
async def startup():
    logger.info("PrivAware API starting up...")
    logger.info("Frontend origin: %s", FRONTEND_ORIGIN)
    logger.info("Rate limit: %s", RATE_LIMIT)
    init_cache()
    logger.info("Cache initialised")


# ---------------------------------------------------------------------------
# URL validation and normalisation
# ---------------------------------------------------------------------------

_DOMAIN_RE = re.compile(
    r"^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$"
)


def _validate_and_normalise_url(raw_url: str) -> str:
    """
    Validates and normalises a URL.
    - Only allows http:// and https:// schemes
    - Hostname must be a real-looking domain (has a dot and a valid TLD)
      or a public IP address
    - Blocks private/loopback/link-local IPs and localhost (SSRF protection)
    - Strips path, query, fragment — always scans homepage
    - Returns normalised URL e.g. "https://bbc.com"

    Raises HTTPException 400 on invalid input.
    """
    raw_url = raw_url.strip()

    if not raw_url:
        raise HTTPException(status_code=400, detail="URL cannot be empty.")

    # Add scheme if missing so urlparse works correctly
    if not raw_url.startswith(("http://", "https://")):
        raw_url = "https://" + raw_url

    try:
        parsed = urlparse(raw_url)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid URL format.")

    if parsed.scheme not in ("http", "https"):
        raise HTTPException(
            status_code=400,
            detail="Only http and https URLs are supported."
        )

    if not parsed.netloc:
        raise HTTPException(status_code=400, detail="Invalid URL: no domain found.")

    # Hostname (port and credentials stripped)
    hostname = (parsed.hostname or "").lower()
    if not hostname:
        raise HTTPException(status_code=400, detail="Invalid URL: no domain found.")

    # Existing blocklist
    if hostname in BLOCKED_HOSTS or any(hostname.startswith(p) for p in BLOCKED_PREFIXES):
        raise HTTPException(status_code=400, detail="This URL is not allowed.")

    # IP address: only public ones are allowed
    try:
        ip = ipaddress.ip_address(hostname)
    except ValueError:
        ip = None

    if ip is not None:
        if (ip.is_private or ip.is_loopback or ip.is_link_local
                or ip.is_reserved or ip.is_multicast or ip.is_unspecified):
            raise HTTPException(status_code=400, detail="This URL is not allowed.")
    else:
        # Domain name: convert international names to ASCII, then require
        # a dot and a valid-looking TLD ("fgfdgdsfhdhdtj" and "intranet" fail)
        try:
            ascii_host = hostname.encode("idna").decode("ascii")
        except UnicodeError:
            raise HTTPException(
                status_code=400,
                detail="That doesn't look like a valid website address."
            )
        if not _DOMAIN_RE.match(ascii_host):
            raise HTTPException(
                status_code=400,
                detail="That doesn't look like a valid website address."
            )

    # Normalise to homepage — strip path, query, fragment
    return f"{parsed.scheme}://{parsed.netloc}"

def _extract_domain(url: str) -> str:
    """Extracts bare domain from a normalised URL for use as cache key."""
    parsed = urlparse(url)
    # Strip www. prefix for consistent cache keys
    # bbc.com and www.bbc.com should hit the same cache entry
    netloc = parsed.netloc
    if netloc.startswith("www."):
        netloc = netloc[4:]
    return netloc


# ---------------------------------------------------------------------------
# Pipeline runner
# ---------------------------------------------------------------------------

def _run_pipeline(url: str) -> dict:
    """
    Runs the full pipeline: behavioral scan + NLP + scoring.
    Returns the combined result dict with score attached.
    Raises HTTPException on unrecoverable pipeline errors.
    """
    logger.info("Running pipeline for: %s", url)
    t0 = time.time()

    try:
        result = run_full_scan(url)
    except Exception as e:
        logger.error("Pipeline error for %s: %s", url, e, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="Scan failed. Please try again later."
        )

    # Determine absence reason if policy was not found
    # (a more specific reason stored in the policy data overrides this
    # inside score_scan)
    absence_reason = None
    if not result.get("policy", {}).get("found", False):
        absence_reason = PolicyAbsenceReason.NOT_FOUND

    # Score the result
    try:
        score = score_scan(
            behavioral_data=result.get("behavioral", {}),
            policy_data=result.get("policy", {}),
            summary_result=result.get("summary_result", {}),
            absence_reason=absence_reason,
        )
    except Exception as e:
        logger.error("Scoring error for %s: %s", url, e, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="Scan completed but scoring failed. Please try again."
        )

    result["score"] = score
    if (result.get("summary_result") or {}).get("source") == "fallback" \
            and not score.get("user_notice"):
        score["user_notice"] = (
            "The policy summary and concerning-practice check could not be "
            "completed, so the policy score may be understated."
        )
    elapsed = time.time() - t0
    logger.info("Pipeline complete for %s in %.1fs", url, elapsed)

    return result


def _is_degraded(result: dict) -> bool:
    policy_reason = (result.get("policy") or {}).get("absence_reason")
    behavioral_error = ((result.get("behavioral") or {}).get("error") or "").lower()
    summary_source = (result.get("summary_result") or {}).get("source")
    return bool(
        policy_reason in ("policy_analysis_unavailable", "scan_timed_out")
        or "load failed" in behavioral_error
        or summary_source == "fallback"
    )


def _cache_unless_degraded(domain: str, result: dict) -> None:
    """Shared by /scan and the background scan worker."""
    if _is_degraded(result):
        logger.info("Not caching degraded result for %s", domain)
    else:
        # Non-fatal if it fails
        store_result(domain, result)


# ---------------------------------------------------------------------------
# Background scan jobs (used by /scan_summary)
# ---------------------------------------------------------------------------
# In-memory, so this assumes ONE uvicorn process (no --workers N).
# Max 2 scans at once so Playwright doesn't eat the machine.

_executor = ThreadPoolExecutor(max_workers=2)
_jobs: dict[str, dict] = {}
_jobs_lock = threading.Lock()

JOB_TTL_SECONDS = 600        # good results: keep in memory 10 min (SQLite has them anyway)
DEGRADED_TTL_SECONDS = 90    # degraded/failed results: expire fast so a retry gets a fresh scan
STUCK_JOB_SECONDS = 300      # a "scanning" job older than this is treated as dead


def _purge_old_jobs() -> None:
    now = time.time()
    with _jobs_lock:
        for d in list(_jobs):
            job = _jobs[d]
            if job["status"] == "scanning":
                if now - job["started"] > STUCK_JOB_SECONDS:
                    del _jobs[d]
                continue
            ttl = DEGRADED_TTL_SECONDS if job.get("degraded") else JOB_TTL_SECONDS
            if now - job["finished"] > ttl:
                del _jobs[d]


def _scan_worker(url: str, domain: str) -> None:
    try:
        result = _run_pipeline(url)
        _cache_unless_degraded(domain, result)
        degraded = _is_degraded(result)
        serialized = serialize_scan_result(result)
        with _jobs_lock:
            _jobs[domain] = {
                "status": "done",
                "result": serialized,
                "finished": time.time(),
                "degraded": degraded,
            }
    except HTTPException as e:
        with _jobs_lock:
            _jobs[domain] = {
                "status": "failed",
                "error": str(e.detail),
                "finished": time.time(),
                "degraded": True,
            }
    except Exception as e:
        logger.error("Worker error for %s: %s", domain, e, exc_info=True)
        with _jobs_lock:
            _jobs[domain] = {
                "status": "failed",
                "error": "Scan failed. Please try again later.",
                "finished": time.time(),
                "degraded": True,
            }


def _status_for(domain: str):
    """Current status dict for a domain, or None if nothing is known."""
    cached = get_cached_result(domain)
    if cached is not None:
        try:
            return {"status": "done", "result": serialize_scan_result(cached)}
        except Exception as e:
            logger.error(
                "Serialization error on cached result for %s: %s",
                domain, e, exc_info=True,
            )
    with _jobs_lock:
        job = _jobs.get(domain)
        if job is None:
            return None
        if job["status"] == "scanning":
            return {"status": "scanning"}
        if job["status"] == "done":
            return {"status": "done", "result": job["result"]}
        return {"status": "failed", "error": job["error"]}


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    """Health check endpoint. Used to verify the API is running."""
    return {"status": "ok", "service": "PrivAware API"}


@app.post("/scan", response_model=ScanResult)
@limiter.limit(RATE_LIMIT)
async def scan(request: Request) -> ScanResult:
    """
    Main scan endpoint (website).

    Body: { "url": "https://example.com" }
    Returns: ScanResult JSON

    Flow:
    1. Validate and normalise URL
    2. Reuse a stored result if there is one (SQLite, or a recent in-memory job)
    3. Run full pipeline otherwise
    4. Store result in cache (unless it is a temporary failure)
    5. Serialize to ScanResult shape and return
    """
    # Parse request body
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Request body must be valid JSON.")

    raw_url = body.get("url", "")
    if not raw_url:
        raise HTTPException(status_code=400, detail="'url' field is required.")

    # Validate and normalise
    url = _validate_and_normalise_url(raw_url)
    domain = _extract_domain(url)

    logger.info("Scan request: %s (domain: %s)", url, domain)

    # Reuse a finished result: SQLite cache first, then recent in-memory jobs
    # (covers degraded scans the extension just ran, which aren't in SQLite)
    status = _status_for(domain)
    if status is not None and status["status"] == "done":
        logger.info("Returning stored result for %s", domain)
        return status["result"]

    # Run pipeline
    result = await run_in_threadpool(_run_pipeline, url)

    _cache_unless_degraded(domain, result)

    # Serialize and return
    try:
        return serialize_scan_result(result)
    except Exception as e:
        logger.error("Serialization error for %s: %s", url, e, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="Scan completed but result could not be formatted. Please try again."
        )


@app.post("/scan_summary", response_model=ScanStatus)
@limiter.limit(RATE_LIMIT)
async def start_scan_summary(request: Request):
    """
    Extension endpoint: start a scan, or return the cached result.
    Returns immediately. Counts toward the rate limit.
    """
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Request body must be valid JSON.")

    raw_url = body.get("url", "")
    if not raw_url:
        raise HTTPException(status_code=400, detail="'url' field is required.")

    url = _validate_and_normalise_url(raw_url)
    domain = _extract_domain(url)
    _purge_old_jobs()

    status = _status_for(domain)
    if status is not None and status["status"] != "failed":
        return status

    with _jobs_lock:
        job = _jobs.get(domain)
        if job is not None and job["status"] == "scanning":
            return {"status": "scanning"}
        _jobs[domain] = {"status": "scanning", "started": time.time()}

    _executor.submit(_scan_worker, url, domain)
    logger.info("Started background scan for %s", domain)
    return {"status": "scanning"}


@app.get("/scan_summary", response_model=ScanStatus)
@limiter.limit("120/minute")
async def poll_scan_summary(request: Request, url: str):
    """Extension endpoint: poll a scan's progress. Never starts a scan."""
    domain = _extract_domain(_validate_and_normalise_url(url))
    _purge_old_jobs()

    status = _status_for(domain)
    if status is None:
        return {"status": "failed", "error": "No scan found for this site. Start one first."}
    return status


# ---------------------------------------------------------------------------
# Global error handler — never expose internal details to client
# ---------------------------------------------------------------------------

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error("Unhandled exception: %s", exc, exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected error occurred. Please try again later."}
    )