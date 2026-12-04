import { Eye, Package, AlertTriangle, Bell } from "lucide-react";
import type { TopFinding } from "../utils/findings";

const ICONS = { tracker: Eye, cookie: Package, missing: AlertTriangle, permission: Bell };

const SEVERITY_STYLE: Record<TopFinding["severity"], string> = {
  high: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-400/30",
  medium: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/30",
  low: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/30",
};

export function FindingRow({ finding }: { finding: TopFinding }) {
  const Icon = ICONS[finding.type];
  return (
    <div className="flex items-start gap-3 rounded-xl border border-line bg-canvas-soft p-3">
      <div className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-canvas text-ink-soft">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-ink">{finding.title}</p>
        {finding.subtitle && (
          <p className="truncate text-[11px] text-ink-mute">{finding.subtitle}</p>
        )}
      </div>
      <span
        className={`flex-none rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ring-1 ring-inset ${SEVERITY_STYLE[finding.severity]}`}
      >
        {finding.severity}
      </span>
    </div>
  );
}