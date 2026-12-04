import { useEffect, useState } from "react";
import { Navbar } from "./components/Navbar";
import { Hero } from "./components/Hero";
import { LoadingState } from "./components/LoadingState";
import { Dashboard } from "./components/Dashboard";
import { HowItWorks } from "./components/HowItWorks";
import { AboutPage } from "./components/AboutPage";
import { fetchScan } from "./api/scan";
import type { ScanResult } from "./data/mockScans";

type Stage = "idle" | "loading" | "results" | "error" | "howitworks" | "about";

export default function App() {
  const [stage, setStage] = useState<Stage>("idle");
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const handleScan = (u: string) => {
    setUrl(u);
    setStage("loading");
  };

  // NEW: deep link from the browser extension (?url=https://example.com)
  // Runs once on first load. It only sets state to the same values if
  // React StrictMode runs it twice, so it can't trigger a duplicate scan.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const deepLinkUrl = params.get("url")?.trim();
    if (!deepLinkUrl) return;

    // Remove ?url= from the address bar so a refresh or "Scan another"
    // doesn't re-trigger the scan.
    window.history.replaceState({}, "", window.location.pathname);

    handleScan(deepLinkUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Runs the real fetch whenever we enter "loading"
  useEffect(() => {
    if (stage !== "loading") return;

    let cancelled = false;

    fetchScan(url)
      .then((data) => {
        if (cancelled) return;
        setResult(data);
        setStage("results");
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMessage(err.message || "Something went wrong while scanning.");
        setStage("error");
      });

    return () => {
      cancelled = true;
    };
  }, [stage, url]);

  const handleRescan = () => {
    setStage("idle");
    setResult(null);
    setUrl("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigate = (page: "scanner" | "howitworks" | "about") => {
    if (page === "scanner") {
      setStage("idle");
      setResult(null);
      setUrl("");
    } else {
      setStage(page);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const activePage =
    stage === "howitworks" || stage === "about" ? stage : "scanner";

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar activePage={activePage} onNavigate={handleNavigate} />
      <main className="flex-1">
        {stage === "idle" && <Hero onScan={handleScan} />}
        {stage === "loading" && <LoadingState url={url} />}
        {stage === "results" && result && (
          <Dashboard data={result} onRescan={handleRescan} />
        )}
        {stage === "error" && (
          <div className="mx-auto max-w-xl px-4 py-24 text-center">
            <p className="text-lg font-semibold text-ink">Scan failed</p>
            <p className="mt-2 text-sm text-ink-mute">{errorMessage}</p>
            <button
              onClick={handleRescan}
              className="mt-6 rounded-lg bg-ink px-5 py-2.5 text-sm font-medium text-canvas-soft"
            >
              Try again
            </button>
          </div>
        )}
        {stage === "howitworks" && <HowItWorks />}
        {stage === "about" && <AboutPage />}
      </main>
      <footer className="border-t border-line bg-canvas-soft">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-[12.5px] text-ink-mute sm:flex-row sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} PrivAware · Privacy-first by design.</p>
          <div className="flex items-center gap-5">
            <a href="#" className="transition hover:text-ink">Privacy</a>
            <a href="#" className="transition hover:text-ink">Terms</a>
            <a href="#" className="transition hover:text-ink">Status</a>
            <a href="#" className="transition hover:text-ink">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}