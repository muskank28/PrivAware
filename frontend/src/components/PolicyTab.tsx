import {
  CheckCircle2,
  X,
  FileText,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import type { MissingSection, ScanResult } from "../data/mockScans";
import { TabIntro, SectionEyebrow } from "./ui/Editorial";

const categoryColor: Record<string, string> = {
  "Third Party Sharing": "bg-red-50 text-red-700 ring-red-200",
  "Data Retention": "bg-amber-50 text-amber-800 ring-amber-200",
  "User Rights": "bg-emerald-50 text-emerald-700 ring-emerald-200",
  "Children's Privacy": "bg-sky-50 text-sky-700 ring-sky-200",
  "International Transfers": "bg-iris-50 text-iris-700 ring-iris-200",
  "Cookies & Tracking": "bg-amber-50 text-amber-800 ring-amber-200",
  Security: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  "First Party Data Collection": "bg-sky-50 text-sky-700 ring-sky-200",
  "User Control": "bg-emerald-50 text-emerald-700 ring-emerald-200",
  "Do Not Track": "bg-iris-50 text-iris-700 ring-iris-200",
};

const levelBadge: Record<MissingSection["level"], string> = {
  critical: "bg-red-50 text-red-700 ring-red-200",
  important: "bg-amber-50 text-amber-800 ring-amber-200",
  recommended: "bg-iris-50 text-iris-700 ring-iris-200",
};
const levelLabel: Record<MissingSection["level"], string> = {
  critical: "Critical",
  important: "Important",
  recommended: "Recommended",
};


export function PolicyTab({ data }: { data: ScanResult }) {
  // Policy was not found / not analyzed: don't show empty sections
  // that would look like "nothing is missing".
  if (data.policyScore === -1) {
    return (
      <div className="mx-auto max-w-4xl">
        <TabIntro
          eyebrow="Section 02 · Policy"
          title="What the fine print actually says."
          description="A reading of the site's privacy policy, translated from legalese into plain language and organized by the disclosures that matter most."
        />
        <div className="rounded-2xl border border-line bg-canvas-soft p-8 text-center">
          <p className="text-[15px] font-semibold text-ink">
            Policy analysis unavailable
          </p>
          <p className="mt-2 text-[13.5px] text-ink-mute">
            The privacy policy couldn't be found or analyzed for this scan, so
            there is no summary or list of missing sections to show.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <TabIntro
        eyebrow="Section 02 · Policy"
        title="What the fine print actually says."
        description="A reading of the site's privacy policy, translated from legalese into plain language and organized by the disclosures that matter most."
      />

      <div className="space-y-8">
        {/* Plain English — editorial pull-quote style */}
        <section className="relative overflow-hidden rounded-2xl border border-line bg-canvas-soft">
          <div className="absolute inset-y-0 left-0 w-[3px] bg-iris-600" />
          <div className="p-6 sm:p-8">
            <SectionEyebrow index="§ I" label="Summary" />
            <div className="mt-5 flex items-center gap-3">
              <FileText className="h-4 w-4 text-iris-600" />
              <h3 className="text-[13px] font-semibold uppercase tracking-wider text-ink">
                Plain English Summary
              </h3>
            </div>
            <div className="mt-4 rounded-xl border border-iris-100 bg-canvas p-6 sm:p-7">
              {/* Decorative quote marks */}
              <svg
                className="mb-2 h-6 w-6 text-iris-300"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M7.17 6C4.32 6 2 8.32 2 11.17c0 2.61 1.94 4.77 4.46 5.11-.25.85-.74 1.62-1.45 2.22-.17.15-.23.39-.14.6.08.21.28.34.51.34 3.14 0 5.62-2.53 5.62-5.66V11.17C11 8.32 8.68 6 5.83 6h1.34zm9 0c-2.85 0-5.17 2.32-5.17 5.17v2.61c0 3.13 2.48 5.66 5.62 5.66.23 0 .43-.13.51-.34.09-.21.03-.45-.14-.6-.71-.6-1.2-1.37-1.45-2.22 2.52-.34 4.46-2.5 4.46-5.11C20 8.32 17.68 6 14.83 6h1.34z" />
              </svg>
              <p className="font-serif text-[20px] leading-relaxed text-ink sm:text-[22px]">
                {data.plainEnglish}
              </p>
            </div>
          </div>
        </section>

        {/* Policy Breakdown */}
        <section className="relative overflow-hidden rounded-2xl border border-line bg-canvas-soft">
          <div className="absolute inset-y-0 left-0 w-[3px] bg-iris-600" />
          <div className="border-b border-line-soft p-6 sm:p-8">
            <SectionEyebrow index="§ II" label="Breakdown" />
            <h3 className="mt-3 text-[17px] font-semibold tracking-tight text-ink">
              Classified policy segments
            </h3>
            <p className="mt-1.5 font-serif text-[15px] italic leading-snug text-ink-soft">
              Each clause parsed and categorized by subject matter.
            </p>
          </div>
          <ul className="divide-y divide-line-soft">
            {data.policySegments.map((seg, i) => (
              <li key={seg.category} className="p-6 sm:p-8">
                <div className="flex items-start gap-4">
                  <span className="mt-1 font-mono text-[11px] font-semibold text-iris-600">
                    § {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                          categoryColor[seg.category] ??
                          "bg-canvas text-ink-soft ring-line"
                        }`}
                      >
                        {seg.category}
                      </span>
                    </div>
                    <p className="font-serif text-[16px] leading-relaxed text-ink-soft">
                      {seg.summary}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Missing Sections */}
          <section className="relative overflow-hidden rounded-2xl border border-line bg-canvas-soft">
            <div className="absolute inset-y-0 left-0 w-[3px] bg-red-500" />
            <div className="border-b border-line-soft p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700 ring-1 ring-red-100">
                  <ShieldX className="h-[17px] w-[17px]" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold tracking-tight text-ink">
                    Missing disclosures
                  </h3>
                  <p className="text-[12.5px] text-ink-mute">
                    Expected but absent
                  </p>
                </div>
              </div>
            </div>

            {data.missingSections.length === 0 ? (
              <div className="flex items-center gap-3 p-6">
                <CheckCircle2 className="h-5 w-5 flex-none text-emerald-600" />
                <p className="font-serif text-[15px] italic text-ink-soft">
                  No critical sections appear to be missing.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line-soft">
                {data.missingSections.map((m) => (
                  <li
                    key={m.name}
                    className="flex items-center justify-between gap-3 p-4 px-6"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full bg-red-100 text-red-700">
                        <X className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                      <span className="text-[13.5px] font-medium text-ink">
                        {m.name}
                      </span>
                    </div>
                    <span
                      className={`inline-flex flex-none items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset ${levelBadge[m.level]}`}
                    >
                      {levelLabel[m.level]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Positive Findings */}
          <section className="relative overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/40">
            <div className="absolute inset-y-0 left-0 w-[3px] bg-emerald-600" />
            <div className="border-b border-emerald-100 p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200">
                  <ShieldCheck className="h-[17px] w-[17px]" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold tracking-tight text-ink">
                    Positive findings
                  </h3>
                  <p className="text-[12.5px] text-ink-mute">
                    What this policy does well
                  </p>
                </div>
              </div>
            </div>
            {data.positiveFindings.length === 0 ? (
              <p className="p-6 font-serif text-[14px] italic text-ink-mute">
                No notable positive disclosures identified.
              </p>
            ) : (
              <ul className="space-y-3 p-6">
                {data.positiveFindings.map((f, i) => (
                  <li key={f} className="flex items-start gap-3">
                    <span className="mt-1 font-mono text-[10.5px] font-medium text-emerald-700/70">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none text-emerald-600" />
                    <span className="font-serif text-[14.5px] italic leading-snug text-ink-soft">
                      {f}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Closing flourish */}
        <div className="flex items-center justify-center gap-3 pt-4">
          <span className="h-px w-12 bg-line" />
          <span className="font-serif text-[13px] italic text-ink-mute">
            End of report
          </span>
          <span className="h-px w-12 bg-line" />
        </div>
      </div>
    </div>
  );
}