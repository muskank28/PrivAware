"""
cache.py — SQLite caching layer for PrivAware
Lives at api/cache.py

Cache key: normalized domain (e.g. "bbc.com")
Cache value: full internal pipeline result as JSON string
TTL: 30 days (configurable via CACHE_TTL_DAYS env variable)

Design notes:
- Stores the internal pipeline result (run_full_scan output + score),
  NOT the frontend-shaped ScanResult. Serialization happens at response
  time in serializer.py so we can change the frontend shape without
  invalidating the cache.
- SQLite file path configurable via CACHE_DB_PATH env variable.
  Defaults to "cache/privaware_cache.db" relative to project root.
- Thread safety: SQLite WAL mode enabled. Sufficient for FYP scope
  (single server, low concurrency). Not suitable for multi-process
  deployment without a proper DB.
"""

import sqlite3
import json
import os
import time
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Configuration — read from env, fall back to safe defaults
# ---------------------------------------------------------------------------

CACHE_DB_PATH = os.getenv("CACHE_DB_PATH", "cache/privaware_cache.db")
CACHE_TTL_DAYS = int(os.getenv("CACHE_TTL_DAYS", "30"))
CACHE_TTL_SECONDS = CACHE_TTL_DAYS * 24 * 60 * 60


# ---------------------------------------------------------------------------
# DB initialisation
# ---------------------------------------------------------------------------

def _get_connection() -> sqlite3.Connection:
    """
    Opens a connection to the SQLite cache DB.
    Creates the DB file and parent directory if they don't exist.
    WAL mode enabled for better concurrent read performance.
    """
    db_path = Path(CACHE_DB_PATH)
    db_path.parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_cache() -> None:
    """
    Creates the cache table if it doesn't exist.
    Call this once at FastAPI startup.
    """
    conn = _get_connection()
    try:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS scan_cache (
                domain      TEXT PRIMARY KEY,
                result_json TEXT NOT NULL,
                cached_at   INTEGER NOT NULL
            )
        """)
        conn.commit()
        logger.info("Cache initialised at %s (TTL: %d days)", CACHE_DB_PATH, CACHE_TTL_DAYS)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Public interface
# ---------------------------------------------------------------------------

def get_cached_result(domain: str) -> dict | None:
    """
    Returns the cached pipeline result for a domain if it exists and
    is within TTL. Returns None on cache miss or expired entry.

    Args:
        domain: normalised domain string e.g. "bbc.com"

    Returns:
        Deserialised pipeline result dict, or None.
    """
    conn = _get_connection()
    try:
        row = conn.execute(
            "SELECT result_json, cached_at FROM scan_cache WHERE domain = ?",
            (domain,)
        ).fetchone()

        if row is None:
            logger.debug("Cache miss: %s", domain)
            return None

        result_json, cached_at = row
        age_seconds = time.time() - cached_at

        if age_seconds > CACHE_TTL_SECONDS:
            logger.info("Cache expired for %s (age: %.1f days)", domain, age_seconds / 86400)
            _delete_entry(conn, domain)
            return None

        logger.info(
            "Cache hit: %s (age: %.1f days, TTL: %d days)",
            domain, age_seconds / 86400, CACHE_TTL_DAYS
        )
        return json.loads(result_json)

    except Exception as e:
        logger.error("Cache read error for %s: %s", domain, e)
        return None
    finally:
        conn.close()


def store_result(domain: str, result: dict) -> None:
    """
    Stores a pipeline result in the cache.
    Overwrites any existing entry for this domain.

    Args:
        domain: normalised domain string e.g. "bbc.com"
        result: full internal pipeline result dict from run_full_scan + score
    """
    conn = _get_connection()
    try:
        conn.execute(
            """
            INSERT OR REPLACE INTO scan_cache (domain, result_json, cached_at)
            VALUES (?, ?, ?)
            """,
            (domain, json.dumps(result), int(time.time()))
        )
        conn.commit()
        logger.info("Cached result for %s", domain)
    except Exception as e:
        logger.error("Cache write error for %s: %s", domain, e)
        # Cache write failure is non-fatal — result still returned to user
    finally:
        conn.close()


def clear_cache() -> None:
    """
    Deletes all cached entries. Useful for testing and manual resets.
    """
    conn = _get_connection()
    try:
        conn.execute("DELETE FROM scan_cache")
        conn.commit()
        logger.info("Cache cleared")
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _delete_entry(conn: sqlite3.Connection, domain: str) -> None:
    """Deletes a single cache entry. Expects an open connection."""
    try:
        conn.execute("DELETE FROM scan_cache WHERE domain = ?", (domain,))
        conn.commit()
    except Exception as e:
        logger.error("Cache delete error for %s: %s", domain, e)