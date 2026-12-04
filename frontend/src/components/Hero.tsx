import { useState, useRef, useEffect } from "react";
import { Search, Zap, Eye, FileText, Gauge, ArrowRight } from "lucide-react";

interface HeroProps {
  onScan: (url: string) => void;
}

export function Hero({ onScan }: HeroProps) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const sectionRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  // Cursor spotlight tracking
  useEffect(() => {
    const section = sectionRef.current;
    const glow = glowRef.current;
    if (!section || !glow) return;

    const handleMove = (e: MouseEvent) => {
      const rect = section.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      glow.style.left = `${x}px`;
      glow.style.top = `${y}px`;
      glow.style.opacity = "1";
    };
    const handleLeave = () => {
      glow.style.opacity = "0";
    };
    section.addEventListener("mousemove", handleMove);
    section.addEventListener("mouseleave", handleLeave);
    return () => {
      section.removeEventListener("mousemove", handleMove);
      section.removeEventListener("mouseleave", handleLeave);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setError("Please enter a website URL.");
      return;
    }
    const normalized = trimmed.match(/^https?:\/\//i) ? trimmed : `https://${trimmed}`;
    try {
      new URL(normalized);
    } catch {
      setError("That doesn't look like a valid URL.");
      return;
    }
    setError(null);
    onScan(normalized);
  };

  const examples = ["nytimes.com", "airbnb.com", "reddit.com", "wikipedia.org"];

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden px-4 pb-20 pt-16 sm:pt-24"
    >
      {/* Dot grid background */}
      <div className="dot-grid dot-grid-fade absolute inset-0 -z-0" />
      {/* Cursor spotlight */}
      <div ref={glowRef} className="cursor-glow opacity-0" />

      <div className="relative z-10 mx-auto max-w-3xl text-center">
        {/* Badge */}
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-canvas-soft px-3 py-1 text-xs font-medium text-ink-soft shadow-sm">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-iris-400 opacity-75"></span>
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-iris-500"></span>
          </span>
          Real-time privacy analysis
        </div>

        {/* Headline */}
        <h1 className="text-balance text-[44px] font-semibold leading-[1.05] tracking-tight text-ink sm:text-6xl">
          See what websites{" "}
          <span className="relative inline-block">
            <span className="font-serif italic font-normal text-iris-600">really do</span>
            <svg
              className="absolute -bottom-1 left-0 right-0 w-full"
              height="6"
              viewBox="0 0 200 6"
              preserveAspectRatio="none"
            >
              <path
                d="M0,3 Q50,0 100,3 T200,3"
                stroke="currentColor"
                className="text-iris-400"
                strokeWidth="2"
                fill="none"
                strokeLinecap="round"
                opacity="0.6"
              />
            </svg>
          </span>{" "}
          with your data.
        </h1>

        <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-ink-mute">
          Scan any URL for cookies, trackers, permissions and privacy policy red flags.
        </p>

        {/* Input */}
        <form onSubmit={handleSubmit} className="mx-auto mt-9 max-w-2xl">
          <div className="group flex items-center overflow-hidden rounded-2xl border border-line bg-canvas-soft p-1.5 shadow-[0_1px_2px_rgba(19,26,54,0.04),0_8px_24px_-12px_rgba(19,26,54,0.12)] transition focus-within:border-iris-300 focus-within:shadow-[0_0_0_4px_rgba(91,107,184,0.08),0_8px_24px_-12px_rgba(19,26,54,0.18)]">
            <div className="pl-3 pr-1 text-ink-mute">
              <Search className="h-[18px] w-[18px]" />
            </div>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Enter a website URL, e.g. nytimes.com"
              className="min-w-0 flex-1 bg-transparent px-2 py-3 text-[15px] text-ink placeholder-ink-mute/70 outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-iris-600 px-5 py-2.5 text-sm font-medium text-canvas-soft shadow-sm transition hover:bg-iris-700 active:scale-[0.98]"
            >
              <Zap className="h-4 w-4" fill="currentColor" strokeWidth={2} />
              Scan
            </button>
          </div>
          {error && (
            <p className="mt-2 text-left text-sm text-red-600">{error}</p>
          )}
        </form>

        {/* Try chips */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-1 gap-y-2 text-sm">
          <span className="text-ink-mute">Try:</span>
          {examples.map((ex, i) => (
            <div key={ex} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setUrl(ex)}
                className="rounded-full px-2 py-0.5 font-medium text-ink-soft underline decoration-iris-200 decoration-2 underline-offset-4 transition hover:text-iris-700 hover:decoration-iris-500"
              >
                {ex}
              </button>
              {i < examples.length - 1 && (
                <span className="text-ink-mute/50">·</span>
              )}
            </div>
          ))}
        </div>

        {/* Feature cards */}
        <div className="mt-16 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
          <FeatureCard
            icon={<Eye className="h-[18px] w-[18px]" />}
            title="Behavior analysis"
            description="Detects cookies, trackers and permissions."
          />
          <FeatureCard
            icon={<FileText className="h-[18px] w-[18px]" />}
            title="Policy intelligence"
            description="NLP-classified policy in plain English."
          />
          <FeatureCard
            icon={<Gauge className="h-[18px] w-[18px]" />}
            title="Actionable score"
            description="A single 0–100 risk score with next steps."
          />
        </div>
      </div>
    </section>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-line bg-canvas-soft p-4 transition hover:border-iris-200 hover:shadow-sm">
      <div className="mb-3 flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-iris-50 text-iris-700 ring-1 ring-iris-100">
          {icon}
        </div>
        <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
      </div>
      <p className="text-[13.5px] leading-relaxed text-ink-mute">{description}</p>
      <ArrowRight className="absolute right-3 top-3 h-4 w-4 -translate-x-1 text-ink-mute opacity-0 transition group-hover:translate-x-0 group-hover:opacity-60" />
    </div>
  );
}
