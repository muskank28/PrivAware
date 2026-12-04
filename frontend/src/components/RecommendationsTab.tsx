import {
  Shield,
  XCircle,
  Mail,
  Lock,
  FileText,
  Lightbulb,
  type LucideIcon,
} from "lucide-react";
import type { Priority, ScanResult } from "../data/mockScans";
import { TabIntro, SectionEyebrow } from "./ui/Editorial";

const iconMap: Record<string, LucideIcon> = {
  shield: Shield,
  "x-circle": XCircle,
  mail: Mail,
  lock: Lock,
  "file-text": FileText,
};

const priorityConfig: Record<
  Priority,
  { bg: string; text: string; ring: string; dot: string; label: string }
> = {
  high: {
    bg: "bg-red-50",
    text: "text-red-700",
    ring: "ring-red-200",
    dot: "bg-red-500",
    label: "High priority",
  },
  medium: {
    bg: "bg-amber-50",
    text: "text-amber-800",
    ring: "ring-amber-200",
    dot: "bg-amber-500",
    label: "Medium priority",
  },
  low: {
    bg: "bg-iris-50",
    text: "text-iris-700",
    ring: "ring-iris-200",
    dot: "bg-iris-500",
    label: "Low priority",
  },
};

const generalTips = [
  "Use a tracker-blocking browser like Firefox, Brave, or Safari with intelligent tracking prevention.",
  "Audit installed browser extensions monthly — extensions can read everything you do on websites.",
  "Enable two-factor authentication on every account that supports it.",
  "Use a password manager so you can use unique, strong passwords everywhere.",
  "Review app permissions on your phone every few months and revoke anything unused.",
];

function pad(n: number) {
  return n.toString().padStart(2, "0");
}

export function RecommendationsTab({ data }: { data: ScanResult }) {
  const order: Priority[] = ["high", "medium", "low"];
  const sorted = [...data.recommendations].sort(
    (a, b) => order.indexOf(a.priority) - order.indexOf(b.priority)
  );

  return (
    <div className="mx-auto max-w-4xl">
      <TabIntro
        eyebrow="Section 03 · Recommendations"
        title="What you can do about it."
        description="Concrete, prioritized steps to reduce your privacy exposure on this site and beyond."
      />

      {/* Header card */}
      <div className="mb-6 flex items-center justify-between rounded-2xl border border-line bg-canvas-soft p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-iris-600">
            01 — {pad(sorted.length)}
          </span>
          <span className="h-4 w-px bg-line" />
          <span className="text-[13px] font-medium text-ink-soft">
            Personalized steps for this scan
          </span>
        </div>
        <div className="hidden items-center gap-1.5 text-[11px] font-medium text-ink-mute sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          <span className="h-1.5 w-1.5 rounded-full bg-iris-500" />
          <span className="ml-1">ordered by priority</span>
        </div>
      </div>

      <div className="space-y-3">
        {sorted.map((rec, i) => {
          const Icon = iconMap[rec.icon] ?? Shield;
          const pCfg = priorityConfig[rec.priority];
          return (
            <article
              key={i}
              className="relative overflow-hidden rounded-2xl border border-line bg-canvas-soft p-5 pl-6 transition hover:border-iris-200"
            >
              <span className="absolute left-0 top-0 h-full w-[3px] bg-iris-600" />
              <div className="flex items-start gap-4">
                <div className="flex flex-col items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-iris-600">
                    {pad(i + 1)}
                  </span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-iris-50 text-iris-700 ring-1 ring-iris-100">
                    <Icon className="h-[18px] w-[18px]" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-[15.5px] font-semibold tracking-tight text-ink">
                      {rec.title}
                    </h4>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset ${pCfg.bg} ${pCfg.text} ${pCfg.ring}`}
                    >
                      <span className={`h-1 w-1 rounded-full ${pCfg.dot}`} />
                      {pCfg.label}
                    </span>
                  </div>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-mute">
                    {rec.description}
                  </p>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* General tips */}
      <section className="relative mt-8 overflow-hidden rounded-2xl border border-line bg-canvas-soft">
        <div className="absolute inset-y-0 left-0 w-[3px] bg-iris-600" />
        <div className="border-b border-line-soft p-6 sm:p-7">
          <SectionEyebrow index="06 — ∞" label="Reference" />
          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-iris-50 text-iris-700 ring-1 ring-iris-100">
              <Lightbulb className="h-[17px] w-[17px]" />
            </div>
            <div>
              <h3 className="text-[16px] font-semibold tracking-tight text-ink">
                General Privacy Tips
              </h3>
              <p className="font-serif text-[13.5px] italic text-ink-soft">
                Habits worth adopting on every website you visit.
              </p>
            </div>
          </div>
        </div>
        <ul className="space-y-0 divide-y divide-line-soft">
          {generalTips.map((tip, i) => (
            <li key={tip} className="flex items-start gap-4 p-5 sm:px-7">
              <span className="mt-0.5 font-mono text-[11px] font-semibold text-iris-600">
                {pad(i + 1)}
              </span>
              <span className="font-serif text-[15px] leading-relaxed text-ink-soft">
                {tip}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
