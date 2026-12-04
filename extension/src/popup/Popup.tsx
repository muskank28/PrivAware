import { useEffect, useState } from "react";
import { getPrivacyScan } from "../api/scanApi";
import { getRiskColor } from "../utils/risk";
import { getTopFindings, getActivityFindings, getPolicyFindings } from "../utils/findings";
import { CircularGauge } from "../components/CircularGauge";
import { FindingRow } from "../components/FindingRow";
import { TabBar, type TabKey } from "../components/TabBar";
import type { ScanResult } from "../types/scan";

const DASHBOARD_BASE_URL =
  (import.meta.env.VITE_DASHBOARD_URL as string | undefined) ??
  "https://your-dashboard-domain.example";

function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs[0]);
    });
  });
}

interface ErrorState {
  message: string;
  canRetry: boolean;
}

export default function Popup() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorState | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setResult(null);

    (async () => {
      const tab = await getActiveTab();
      const url = tab?.url;
      if (tab?.id === undefined || !url || !url.startsWith("http")) {
        if (!controller.signal.aborted) {
          setError({ message: "This page can't be scanned.", canRetry: false });
          setLoading(false);
        }
        return;
      }

      try {
        const scan = await getPrivacyScan(url, controller.signal);
        if (controller.signal.aborted) return;
        setResult(scan);
        chrome.runtime.sendMessage({
          type: "SET_BADGE",
          tabId: tab.id,
          score: scan.overallScore,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof TypeError
            ? "Can't reach the PrivAware server. Please try again."
            : err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.";
        setError({ message, canRetry: true });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="w-[360px] text-ink">
      <div className="flex items-center gap-2 px-4 pt-4 pb-3 border-b border-line">
        <img src="/icons/icon48.png" className="w-6 h-6" alt="PrivAware" />
        <span className="font-semibold text-sm tracking-tight">PrivAware</span>
        <span className="ml-auto rounded-full bg-iris-50 px-2 py-0.5 text-[10px] font-semibold text-iris-600">
          BETA
        </span>
      </div>

      {loading && (
        <div className="flex flex-col items-center justify-center py-14 gap-3 px-6 text-center">
          <div className="w-8 h-8 border-2 border-line border-t-iris-600 rounded-full animate-spin" />
          <p className="text-sm text-ink-mute">Scanning this site…</p>
          <p className="text-xs text-ink-mute">
            New sites can take up to a minute. You can close this and reopen it, and the scan will keep running.
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="flex flex-col items-center gap-3 py-10 px-4">
          <p className="text-sm text-ink-mute text-center">{error.message}</p>
          {error.canRetry && (
            <button
              onClick={() => setAttempt((a) => a + 1)}
              className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-canvas-soft transition hover:bg-ink-soft"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {!loading && !error && result && <ResultView result={result} />}
    </div>
  );
}

function ResultView({ result }: { result: ScanResult }) {
  const [tab, setTab] = useState<TabKey>("overview");

  // -1 = no score could be calculated (e.g. site blocked our browser)
  const unavailable = result.overallScore < 0;
  const policyUnavailable = result.policyScore < 0;
  const risk = getRiskColor(unavailable ? 0 : result.overallScore);

  const hostname = (() => {
    try {
      return new URL(result.url).hostname;
    } catch {
      return result.url;
    }
  })();

  const overviewFindings = getTopFindings(result);
  const activityFindings = getActivityFindings(result);
  const policyFindings = getPolicyFindings(result);

  return (
    <div className="px-4 pb-4">
      <p className="text-xs text-ink-mute mt-3 mb-1 truncate text-center">{hostname}</p>

      {unavailable ? (
        <div className="flex flex-col items-center py-6 text-center">
          <div className="inline-flex items-center rounded-full bg-line-soft px-3 py-1 text-xs font-semibold text-ink-mute ring-1 ring-inset ring-line">
            N/A
          </div>
          <p className="mt-3 text-sm text-ink-mute">
            {result.userNotice ?? "We couldn't calculate a privacy score for this site."}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col items-center py-2">
            <CircularGauge score={result.overallScore} />
            <div
              className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${risk.pillBg} ${risk.pillRing} ${risk.text}`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: risk.stroke }} />
              {risk.label}
            </div>
          </div>

          {result.userNotice && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
              {result.userNotice}
            </p>
          )}

          <div className="mt-4">
            <TabBar active={tab} onChange={setTab} />
          </div>

          <div className="mt-3 space-y-2 max-h-[260px] overflow-y-auto">
            {tab === "overview" &&
              (overviewFindings.length > 0 ? (
                overviewFindings.map((f, i) => <FindingRow key={i} finding={f} />)
              ) : result.positiveFindings.length > 0 ? (
                result.positiveFindings.map((text, i) => (
                  <p
                    key={i}
                    className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200"
                  >
                    ✓ {text}
                  </p>
                ))
              ) : (
                <p className="text-sm text-ink-mute text-center py-6">
                  Nothing notable found.
                </p>
              ))}

            {tab === "activity" &&
              (activityFindings.length > 0 ? (
                activityFindings.map((f, i) => <FindingRow key={i} finding={f} />)
              ) : (
                <p className="text-sm text-ink-mute text-center py-6">No activity detected.</p>
              ))}

            {tab === "policy" &&
              (policyFindings.length > 0 ? (
                policyFindings.map((f, i) => <FindingRow key={i} finding={f} />)
              ) : policyUnavailable ? (
                <p className="text-sm text-ink-mute text-center py-6">
                  The privacy policy wasn't analyzed for this scan, so we can't tell what's missing.
                </p>
              ) : (
                <p className="text-sm text-ink-mute text-center py-6">No policy gaps found.</p>
              ))}
          </div>
        </>
      )}

      <button
        onClick={() =>
          chrome.tabs.create({
            url: `${DASHBOARD_BASE_URL}?url=${encodeURIComponent(result.url)}`,
          })
        }
        className="mt-4 w-full rounded-full bg-ink py-2.5 text-sm font-medium text-canvas-soft transition hover:bg-ink-soft"
      >
        View Full Report
      </button>
    </div>
  );
}