import type { ScanResult } from "../types/scan";

export type FindingType = "tracker" | "cookie" | "missing" | "permission";
export type FindingSeverity = "low" | "medium" | "high";

export interface TopFinding {
  type: FindingType;
  title: string;
  subtitle: string;
  severity: FindingSeverity;
}

interface RankedFinding extends TopFinding {
  rank: number;
}

const RANK: Record<string, number> = {
  high: 3, critical: 3,
  important: 2, medium: 2,
  low: 1, recommended: 1,
};

const NORMALIZE: Record<string, FindingSeverity> = {
  high: "high", critical: "high",
  important: "medium", medium: "medium",
  low: "low", recommended: "low",
};

function trackerFindings(result: ScanResult): RankedFinding[] {
  return result.trackers.map((t) => ({
    type: "tracker",
    title: `${t.company} tracker detected`,
    subtitle: t.category,
    severity: NORMALIZE[t.severity],
    rank: RANK[t.severity],
  }));
}

function cookieFindings(result: ScanResult, includeLow: boolean): RankedFinding[] {
  const byName = new Map<string, RankedFinding>();
  for (const c of result.cookies) {
    if (!includeLow && c.severity === "low") continue;
    const finding: RankedFinding = {
      type: "cookie",
      title: `${c.name} cookie`,
      subtitle: c.purpose,
      severity: NORMALIZE[c.severity],
      rank: RANK[c.severity],
    };
    const prev = byName.get(c.name);
    if (!prev || finding.rank > prev.rank) byName.set(c.name, finding);
  }
  return [...byName.values()];
}

function missingFindings(result: ScanResult): RankedFinding[] {
  return result.missingSections.map((m) => ({
    type: "missing",
    title: `Missing: ${m.name}`,
    subtitle: "Policy gap",
    severity: NORMALIZE[m.level],
    rank: RANK[m.level],
  }));
}

function permissionFindings(result: ScanResult): RankedFinding[] {
  return result.permissions
    .filter((p) => p.requested)
    .map((p) => ({
      type: "permission",
      title: `${p.name} permission requested`,
      subtitle: "",
      severity: NORMALIZE[p.severity],
      rank: RANK[p.severity],
    }));
}

function sortByRank(findings: RankedFinding[]): TopFinding[] {
  return [...findings].sort((a, b) => b.rank - a.rank);
}

// Overview tab — mixed top 3, across everything
export function getTopFindings(result: ScanResult, count = 3): TopFinding[] {
  const all = [
    ...trackerFindings(result),
    ...cookieFindings(result, false),
    ...missingFindings(result),
    ...permissionFindings(result),
  ];
  return sortByRank(all).slice(0, count);
}

// Activity tab — every tracker/cookie/permission, uncapped
export function getActivityFindings(result: ScanResult): TopFinding[] {
  const all = [
    ...trackerFindings(result),
    ...cookieFindings(result, true),
    ...permissionFindings(result),
  ];
  return sortByRank(all);
}

// Policy tab — every missing section, uncapped
export function getPolicyFindings(result: ScanResult): TopFinding[] {
  return sortByRank(missingFindings(result));
}