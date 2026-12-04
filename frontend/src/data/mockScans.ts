export type Severity = "low" | "medium" | "high";
export type Priority = "high" | "medium" | "low";

export interface Cookie {
  name: string;
  domain: string;
  purpose: string;
  severity: Severity;
}

export interface Tracker {
  company: string;
  category: string;
  severity: Severity;
}

export interface Permission {
  name: string;
  requested: boolean;
  severity: Severity;
}

export interface PolicySegment {
  category: string;
  summary: string;
}

export interface MissingSection {
  name: string;
  level: "critical" | "important" | "recommended";
}

export interface Recommendation {
  title: string;
  description: string;
  icon: string;
  priority: Priority;
}

export interface ScanResult {
  url: string;
  overallScore: number;
  behavioralScore: number;
  policyScore: number;
  plainEnglish: string;
  userNotice?: string;
  cookies: Cookie[];
  trackers: Tracker[];
  permissions: Permission[];
  policySegments: PolicySegment[];
  missingSections: MissingSection[];
  positiveFindings: string[];
  recommendations: Recommendation[];
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const COOKIE_POOL: Cookie[] = [
  { name: "_ga", domain: "google-analytics.com", purpose: "Analytics", severity: "medium" },
  { name: "_fbp", domain: "facebook.com", purpose: "Advertising", severity: "high" },
  { name: "session_id", domain: "first-party", purpose: "Authentication", severity: "low" },
  { name: "_gid", domain: "google-analytics.com", purpose: "Analytics", severity: "medium" },
  { name: "ajs_user_id", domain: "segment.io", purpose: "User identification", severity: "high" },
  { name: "csrftoken", domain: "first-party", purpose: "Security", severity: "low" },
  { name: "_hjSessionUser", domain: "hotjar.com", purpose: "Session replay", severity: "high" },
  { name: "IDE", domain: "doubleclick.net", purpose: "Ad targeting", severity: "high" },
  { name: "tt_pixel_id", domain: "tiktok.com", purpose: "Ad targeting", severity: "high" },
  { name: "lang", domain: "first-party", purpose: "Preferences", severity: "low" },
];

const TRACKER_POOL: Tracker[] = [
  { company: "Google Analytics", category: "Analytics", severity: "medium" },
  { company: "Meta Pixel", category: "Advertising", severity: "high" },
  { company: "Hotjar", category: "Session Replay", severity: "high" },
  { company: "Segment", category: "Customer Data", severity: "medium" },
  { company: "DoubleClick", category: "Advertising", severity: "high" },
  { company: "TikTok Pixel", category: "Advertising", severity: "high" },
  { company: "LinkedIn Insight", category: "Advertising", severity: "medium" },
  { company: "Cloudflare", category: "Infrastructure", severity: "low" },
  { company: "Stripe", category: "Payments", severity: "low" },
  { company: "Intercom", category: "Support", severity: "medium" },
];

export function scan(url: string): ScanResult {
  const seed = hash(url.toLowerCase().trim());
  const overallScore = 25 + (seed % 70);
  const behavioralScore = Math.max(0, Math.min(100, overallScore + ((seed % 17) - 8)));
  const policyScore = Math.max(0, Math.min(100, overallScore + ((seed % 23) - 11)));

  const cookieCount = 4 + (seed % 5);
  const cookies: Cookie[] = [];
  for (let i = 0; i < cookieCount; i++) {
    cookies.push(COOKIE_POOL[(seed + i * 7) % COOKIE_POOL.length]);
  }

  const trackerCount = 3 + (seed % 5);
  const trackers: Tracker[] = [];
  const used = new Set<string>();
  let attempt = 0;
  while (trackers.length < trackerCount && attempt < 30) {
    const t = TRACKER_POOL[(seed + attempt * 5) % TRACKER_POOL.length];
    if (!used.has(t.company)) {
      trackers.push(t);
      used.add(t.company);
    }
    attempt++;
  }

  const permList = ["Location", "Camera", "Microphone", "Notifications", "Clipboard", "Bluetooth"];
  const permissions: Permission[] = permList.map((p, i) => {
    const requested = ((seed >> i) & 1) === 1;
    const severity: Severity = !requested
      ? "low"
      : p === "Camera" || p === "Microphone" || p === "Location"
        ? "high"
        : "medium";
    return { name: p, requested, severity };
  });

  const allSegments: PolicySegment[] = [
    {
      category: "Third Party Sharing",
      summary:
        "Personal data may be shared with advertising and analytics partners including Meta, Google, and TikTok for targeted advertising and measurement.",
    },
    {
      category: "Data Retention",
      summary:
        "User data is retained for up to 36 months after account closure for legitimate business purposes including fraud prevention and dispute resolution.",
    },
    {
      category: "User Rights",
      summary:
        "You can request data deletion, portability and access under GDPR and CCPA via a self-service privacy portal accessible from your account settings.",
    },
    {
      category: "Children's Privacy",
      summary:
        "The service is not intended for users under 13. Identified accounts are deleted within 30 days of detection.",
    },
    {
      category: "International Transfers",
      summary:
        "Personal data may be transferred to servers located outside the EEA under Standard Contractual Clauses approved by the European Commission.",
    },
    {
      category: "Cookies & Tracking",
      summary:
        "First and third-party cookies are used for personalization, advertising and measurement. Consent can be managed via the cookie banner.",
    },
    {
      category: "Security",
      summary:
        "Data is encrypted in transit using TLS 1.2+ and at rest using AES-256. Access is restricted on a need-to-know basis.",
    },
  ];

  const policySegments = allSegments.slice(0, 5 + (seed % 3));

  const missingPool: MissingSection[] = [
    { name: "Data breach notification timeline", level: "critical" },
    { name: "Automated decision-making disclosure", level: "critical" },
    { name: "Algorithmic profiling opt-out", level: "important" },
    { name: "Third-party processor list", level: "important" },
    { name: "Children's age verification policy", level: "recommended" },
    { name: "Data Protection Officer contact", level: "recommended" },
  ];
  const missingSections: MissingSection[] = [];
  if (policyScore > 40) missingSections.push(missingPool[seed % missingPool.length]);
  if (policyScore > 55) missingSections.push(missingPool[(seed + 2) % missingPool.length]);
  if (policyScore > 70) missingSections.push(missingPool[(seed + 4) % missingPool.length]);
  // dedupe
  const seen = new Set<string>();
  const dedupedMissing = missingSections.filter((m) => {
    if (seen.has(m.name)) return false;
    seen.add(m.name);
    return true;
  });

  const positiveFindings: string[] = [];
  if (policyScore < 90) positiveFindings.push("Clear contact details for privacy inquiries");
  if (policyScore < 75) positiveFindings.push("Explicit support for GDPR & CCPA data rights");
  if (policyScore < 60) positiveFindings.push("Strong encryption disclosed (TLS 1.2+, AES-256)");
  if (policyScore < 45) positiveFindings.push("Plain-language summary at top of policy");
  if (policyScore < 30) positiveFindings.push("Last-updated date visible and recent");

  const plainEnglish =
    overallScore > 65
      ? "This site collects significant personal data and shares it broadly with advertising partners. The privacy policy is vague on retention practices and lacks several key regulatory disclosures. We classify this as high risk for most users."
      : overallScore > 35
        ? "This site collects standard analytics and uses some advertising trackers. The privacy policy covers user rights but contains a few areas of concern around third-party sharing and retention. Moderate risk overall."
        : "This site collects minimal data and uses few third-party services. The privacy policy is clear, well-organized and offers strong user controls. Low risk for most users.";

  const recommendations: Recommendation[] = [
    {
      title: "Block third-party cookies",
      description:
        "Enable strict cookie blocking in your browser or use a tool like uBlock Origin to limit the advertising trackers found on this site.",
      icon: "shield",
      priority: overallScore > 60 ? "high" : "medium",
    },
    {
      title: "Decline non-essential consent",
      description:
        "When prompted, reject advertising and analytics cookies. Use 'Reject All' rather than closing the banner with the X.",
      icon: "x-circle",
      priority: "high",
    },
    {
      title: "Use a private email alias",
      description:
        "If signing up, consider using an alias service like Apple Hide My Email or SimpleLogin to limit cross-site tracking and breach exposure.",
      icon: "mail",
      priority: "medium",
    },
    {
      title: "Review browser permissions",
      description:
        "This site requests sensitive permissions. Deny location, microphone and camera access unless strictly required for a feature you actively use.",
      icon: "lock",
      priority: overallScore > 50 ? "high" : "low",
    },
    {
      title: "Exercise your data rights",
      description:
        "Use the site's privacy portal to request a copy of your data and delete your account when you stop using the service.",
      icon: "file-text",
      priority: "low",
    },
  ];

  return {
    url,
    overallScore,
    behavioralScore,
    policyScore,
    plainEnglish,
    cookies,
    trackers,
    permissions,
    policySegments,
    missingSections: dedupedMissing,
    positiveFindings,
    recommendations,
  };
}
