export type Severity = "low" | "medium" | "high";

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
  priority: "high" | "medium" | "low";
}

export interface ScanResult {
  url: string;
  overallScore: number; // 0-100, or -1 when no score could be calculated
  behavioralScore: number;
  policyScore: number;
  plainEnglish: string;
  userNotice?: string | null;
  cookies: Cookie[];
  trackers: Tracker[];
  permissions: Permission[];
  policySegments: PolicySegment[];
  missingSections: MissingSection[];
  positiveFindings: string[];
  recommendations: Recommendation[];
}