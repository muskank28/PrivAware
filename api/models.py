from pydantic import BaseModel
from typing import Literal, List, Optional


class Cookie(BaseModel):
    name: str
    domain: str
    purpose: str
    severity: Literal["low", "medium", "high"]


class Tracker(BaseModel):
    company: str
    category: str
    severity: Literal["low", "medium", "high"]


class Permission(BaseModel):
    name: str
    requested: bool
    severity: Literal["low", "medium", "high"]


class PolicySegment(BaseModel):
    category: str
    summary: str
    # tone removed — classifier only identifies topic, not whether
    # the practice is good or bad for the user. Deferred to future version.


class MissingSection(BaseModel):
    name: str
    level: Literal["critical", "important", "recommended"]


class Recommendation(BaseModel):
    title: str
    description: str
    icon: str  # one of: "shield", "x-circle", "mail", "lock", "file-text"
    priority: Literal["high", "medium", "low"]


class ScanResult(BaseModel):
    url: str
    overallScore: int           # 0-100, -1 if no score could be calculated
    behavioralScore: int        # 0-100, -1 if behavioral scan was blocked
    policyScore: int            # 0-100, -1 if policy not found
    plainEnglish: str           # 1-paragraph summary from summarizer
    cookies: List[Cookie]
    trackers: List[Tracker]
    permissions: List[Permission]
    policySegments: List[PolicySegment]
    missingSections: List[MissingSection]
    positiveFindings: List[str]
    recommendations: List[Recommendation]
    userNotice: Optional[str] = None   # shown when policy absent/inaccessible


class ScanStatus(BaseModel):
    """Response for /scan_summary (used by the Chrome extension)."""
    status: Literal["scanning", "done", "failed"]
    result: Optional[ScanResult] = None
    error: Optional[str] = None