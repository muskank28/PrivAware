import { useState } from "react";
import {
  Globe,
  RotateCcw,
  Share2,
  Check,
  Download,
  Eye,
  FileText,
  Lightbulb,
} from "lucide-react";
import type { ScanResult } from "../data/mockScans";
import { exportReportAsPdf } from "../utils/exportReport";
import { RiskGauge } from "./RiskGauge";
import { BehaviorTab } from "./BehaviorTab";
import { PolicyTab } from "./PolicyTab";
import { RecommendationsTab } from "./RecommendationsTab";

type TabKey = "behavior" | "policy" | "recommendations";

const TABS: { key: TabKey; label: string; icon: typeof Eye }[] = [
  { key: "behavior", label: "Behavior", icon: Eye },
  { key: "policy", label: "Policy", icon: FileText },
  { key: "recommendations", label: "Recommendations", icon: Lightbulb },
];

function ScoreCard({
  eyebrowNumber,
  label,
  score,
}: {
  eyebrowNumber: string;
  label: string;
  score: number;
}) {
  const isNA = score === -1;
  const tone = isNA
    ? { bar: "bg-line" }
    : score <= 35
      ? { bar: "bg-emerald-500" }
      : score <= 65
        ? { bar: "bg-amber-500" }
        : { bar: "bg-red-500" };

  return (
    <div className="flex-1 rounded-2xl border border-line bg-canvas-soft p-5">
      <p className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink-mute">
        <span className="font-mono text-iris-600">{eyebrowNumber}</span>
        <span className="h-px w-3 bg-line" />
        <span>{label}</span>
      </p>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-[44px] font-semibold leading-none text-iris-700 tabular-nums">
          {isNA ? "N/A" : score}
        </span>
        {!isNA && (
          <span className="pb-1 text-[13px] font-medium text-ink-mute">/ 100</span>
        )}
      </div>
      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-line-soft">
        <div
          className={`h-full rounded-full ${tone.bar} transition-all duration-1000 ease-out`}
          style={{ width: isNA ? "100%" : `${score}%` }}
        />
      </div>
    </div>
  );
}

export function Dashboard({
  data,
  onRescan,
}: {
  data: ScanResult;
  onRescan: () => void;
}) {
  const [tab, setTab] = useState<TabKey>("behavior");
  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "failed">(
    "idle"
  );
  const [pdfBlocked, setPdfBlocked] = useState(false);

  let displayUrl = data.url;
  try {
    displayUrl = new URL(data.url).hostname.replace(/^www\./, "");
  } catch { /* noop */ }

  // Shares a short text summary of the scan. Uses the phone/OS share sheet
  // if the browser supports it, otherwise copies the text to the clipboard.
  const handleShare = async () => {
    const riskLabel =
      data.overallScore <= 35
        ? "Low Risk"
        : data.overallScore <= 65
          ? "Moderate Risk"
          : "High Risk";
    const fmt = (s: number) => (s === -1 ? "N/A" : `${s}/100`);

    const text =
      `PrivAware scan of ${displayUrl}\n` +
      `Risk score: ${fmt(data.overallScore)} (${riskLabel})\n` +
      `Behavioral: ${fmt(data.behavioralScore)} | Policy: ${fmt(data.policyScore)}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "PrivAware scan",
          text,
          url: window.location.origin,
        });
        return;
      } catch (err) {
        // User closed the share sheet: do nothing
        if ((err as DOMException).name === "AbortError") return;
        // Any other error: fall through to copying
      }
    }

    try {
      await navigator.clipboard.writeText(`${text}\n${window.location.origin}`);
      setShareStatus("copied");
    } catch {
      setShareStatus("failed");
    }
    setTimeout(() => setShareStatus("idle"), 2000);
  };

  // Opens a clean report in a new tab and starts the print dialog,
  // where the user chooses "Save as PDF".
  const handlePdf = () => {
    const ok = exportReportAsPdf(data, displayUrl);
    if (!ok) {
      setPdfBlocked(true);
      setTimeout(() => setPdfBlocked(false), 3000);
    }
  };

  // No overall score at all: show a "couldn't scan" screen instead of
  // a gauge reading -1 (which would look like a green "Low Risk").
  if (data.overallScore === -1) {
    return (
      <section className="px-4 pb-24 pt-8 sm:pt-10">
        <div className="mx-auto max-w-xl rounded-2xl border border-line bg-canvas-soft p-8 text-center fade-in-up">
          <p className="text-lg font-semibold text-ink">
            We couldn't scan {displayUrl}
          </p>
          <p className="mt-2 text-sm text-ink-mute">
            {data.userNotice ??
              "The site couldn't be loaded, so no score could be calculated."}
          </p>
          <button
            type="button"
            onClick={onRescan}
            className="mt-6 rounded-lg bg-ink px-5 py-2.5 text-sm font-medium text-canvas-soft"
          >
            Try another site
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="px-4 pb-24 pt-8 sm:pt-10">
      <div className="mx-auto max-w-6xl fade-in-up">
        {/* Header bar */}
        <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-canvas-soft p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-ink text-canvas-soft">
              <Globe className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink-mute">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Scan complete
              </p>
              <p className="mt-1 truncate text-[16px] font-semibold text-ink">
                {displayUrl}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas-soft px-3.5 py-1.5 text-sm font-medium text-ink-soft transition hover:border-iris-200 hover:text-ink"
            >
              {shareStatus === "copied" ? (
                <Check className="h-4 w-4" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              {shareStatus === "copied"
                ? "Copied!"
                : shareStatus === "failed"
                  ? "Couldn't copy"
                  : "Share"}
            </button>
            <button
              type="button"
              onClick={handlePdf}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas-soft px-3.5 py-1.5 text-sm font-medium text-ink-soft transition hover:border-iris-200 hover:text-ink"
            >
              <Download className="h-4 w-4" />
              {pdfBlocked ? "Allow pop-ups" : "Save PDF"}
            </button>
            <button
              type="button"
              onClick={onRescan}
              className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-sm font-medium text-canvas-soft transition hover:bg-ink-soft"
            >
              <RotateCcw className="h-4 w-4" />
              New scan
            </button>
          </div>
        </div>

        {data.userNotice && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <span className="mt-0.5 h-2 w-2 flex-none rounded-full bg-amber-500" />
            <p className="text-[13.5px] leading-relaxed text-amber-900">
              {data.userNotice}
            </p>
          </div>
        )}

        {/* Score section */}
        <div className="relative overflow-hidden rounded-2xl border border-line bg-canvas-soft">
          <div className="dot-grid absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_50%_70%_at_50%_30%,black_30%,transparent_75%)]" />
          <div className="relative px-6 py-10 sm:py-12">
            <div className="flex flex-col items-center">
              <RiskGauge score={data.overallScore} />

              {/* Side-by-side score cards */}
              <div className="mt-10 flex w-full max-w-2xl flex-col gap-3 sm:flex-row">
                <ScoreCard
                  eyebrowNumber="01"
                  label="Behavioral Score"
                  score={data.behavioralScore}
                />
                <ScoreCard
                  eyebrowNumber="02"
                  label="Policy Score"
                  score={data.policyScore}
                />
              </div>

              <p className="mt-6 max-w-2xl text-center text-[13.5px] leading-relaxed text-ink-mute">
                The overall risk score combines observed website behavior
                (cookies, trackers, permissions) with an analysis of the privacy
                policy.{" "}
                <span className="font-serif italic text-ink-soft">
                  Lower is better
                </span>{" "}
                — under 35 indicates strong privacy practices.
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-8">
          <div className="mb-6 inline-flex w-full items-center gap-1 rounded-full border border-line bg-canvas-soft p-1 sm:w-auto">
            {TABS.map(({ key, label, icon: Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-medium transition sm:flex-none ${active
                      ? "bg-ink text-canvas-soft shadow-sm"
                      : "text-ink-mute hover:text-ink"
                    }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>

          <div key={tab} className="fade-in">
            {tab === "behavior" && <BehaviorTab data={data} />}
            {tab === "policy" && <PolicyTab data={data} />}
            {tab === "recommendations" && <RecommendationsTab data={data} />}
          </div>
        </div>
      </div>
    </section>
  );
}