import {
  MapPin,
  Mic,
  Camera,
  Bell,
} from "lucide-react";
import type { ScanResult, Severity } from "../data/mockScans";
import { TabIntro } from "./ui/Editorial";

const sevDot: Record<Severity, string> = {
  low: "bg-emerald-500",
  medium: "bg-amber-500",
  high: "bg-red-500",
};

const sevText: Record<Severity, string> = {
  low: "text-emerald-700",
  medium: "text-amber-700",
  high: "text-red-700",
};

const sevLabel: Record<Severity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};


function permIcon(name: string) {
  switch (name) {
    case "Location": return <MapPin className="h-[18px] w-[18px]" />;
    case "Microphone": return <Mic className="h-[18px] w-[18px]" />;
    case "Camera": return <Camera className="h-[18px] w-[18px]" />;
    case "Notifications": return <Bell className="h-[18px] w-[18px]" />;
    default: return null;
  }
}

// Small caps eyebrow label
function Eyebrow({
  number,
  children,
}: {
  number: string;
  children: React.ReactNode;
}) {
  return (
    <p className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink-mute">
      <span className="font-mono text-iris-600">{number}</span>
      <span className="h-px w-3 bg-line" />
      <span>{children}</span>
    </p>
  );
}

// Bold sans-serif number header — NO serif italic
function NumberHeader({
  count,
  label,
}: {
  count: number;
  label: string;
}) {
  const padded = String(count).padStart(2, "0");
  return (
    <div className="flex items-baseline gap-2.5">
      <span className="text-[52px] font-semibold leading-none text-iris-700 tabular-nums">
        {padded}
      </span>
      <span className="pb-1.5 text-[14px] font-medium text-ink-soft">
        {label}
      </span>
    </div>
  );
}

// Distribution strip — visual severity breakdown
function SeverityStrip({
  high,
  medium,
  low,
  total,
}: {
  high: number;
  medium: number;
  low: number;
  total: number;
}) {
  if (total === 0) return null;
  const hPct = (high / total) * 100;
  const mPct = (medium / total) * 100;
  const lPct = (low / total) * 100;
  return (
    <div>
      <div className="flex h-1 w-full overflow-hidden rounded-full bg-line-soft">
        {high > 0 && <div className="bg-red-500" style={{ width: `${hPct}%` }} />}
        {medium > 0 && <div className="bg-amber-500" style={{ width: `${mPct}%` }} />}
        {low > 0 && <div className="bg-emerald-500" style={{ width: `${lPct}%` }} />}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-mute">
        {high > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
            <span><span className="font-semibold text-ink-soft tabular-nums">{high}</span> high</span>
          </span>
        )}
        {medium > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            <span><span className="font-semibold text-ink-soft tabular-nums">{medium}</span> medium</span>
          </span>
        )}
        {low > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span><span className="font-semibold text-ink-soft tabular-nums">{low}</span> low</span>
          </span>
        )}
      </div>
    </div>
  );
}

export function BehaviorTab({ data }: { data: ScanResult }) {
  // Behavioral scan was blocked: we don't know what the site does,
  // so don't show "0 cookies" (that would look like a clean result).
  if (data.behavioralScore === -1) {
    return (
      <div className="space-y-4">
        <TabIntro
          eyebrow="Section 01 · Behavior"
          title="What this website does in your browser."
          description="A live accounting of the cookies it sets, the third parties it loads, and the permissions it requests — the things you never see but that shape your privacy footprint."
        />
        <div className="rounded-2xl border border-line bg-canvas-soft p-8 text-center">
          <p className="text-[15px] font-semibold text-ink">
            Behavior couldn't be observed
          </p>
          <p className="mt-2 text-[13.5px] text-ink-mute">
            This site blocked our automated browser, so we can't say what
            cookies, trackers or permissions it uses. That is not a sign the
            site is safe.
          </p>
        </div>
      </div>
    );
  }

  const cookieHigh = data.cookies.filter((c) => c.severity === "high").length;
  const cookieMed = data.cookies.filter((c) => c.severity === "medium").length;
  const cookieLow = data.cookies.filter((c) => c.severity === "low").length;

  const trackerHigh = data.trackers.filter((t) => t.severity === "high").length;
  const trackerMed = data.trackers.filter((t) => t.severity === "medium").length;
  const trackerLow = data.trackers.filter((t) => t.severity === "low").length;

  return (
    <div className="space-y-4">
      {/* Korin's editorial heading */}
      <TabIntro
        eyebrow="Section 01 · Behavior"
        title="What this website does in your browser."
        description="A live accounting of the cookies it sets, the third parties it loads, and the permissions it requests — the things you never see but that shape your privacy footprint."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Cookies */}
        <section className="overflow-hidden rounded-2xl border border-line bg-canvas-soft">
          <header className="space-y-4 border-b border-line-soft p-6">
            <Eyebrow number="01">Cookies</Eyebrow>
            <NumberHeader count={data.cookies.length} label="cookies detected" />
            <SeverityStrip
              high={cookieHigh}
              medium={cookieMed}
              low={cookieLow}
              total={data.cookies.length}
            />
          </header>

          <ul className="divide-y divide-line-soft">
            {data.cookies.map((cookie, i) => (
              <li
                key={`${cookie.name}-${i}`}
                className="group flex items-center gap-3.5 px-6 py-3.5 transition hover:bg-canvas/40"
              >
                <span
                  className={`h-2 w-2 flex-none rounded-full ${sevDot[cookie.severity]}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[13px] font-medium text-ink">
                    {cookie.name}
                  </p>
                  <p className="truncate text-[12px] text-ink-mute">
                    {cookie.domain}
                    <span className="mx-1.5 text-ink-mute/40">·</span>
                    {cookie.purpose}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wider ${sevText[cookie.severity]}`}
                >
                  {sevLabel[cookie.severity]}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Trackers */}
        <section className="overflow-hidden rounded-2xl border border-line bg-canvas-soft">
          <header className="space-y-4 border-b border-line-soft p-6">
            <Eyebrow number="02">Entities observing your visit</Eyebrow>
            <NumberHeader count={data.trackers.length} label="tracking services" />
            <SeverityStrip
              high={trackerHigh}
              medium={trackerMed}
              low={trackerLow}
              total={data.trackers.length}
            />
          </header>

          <ul className="divide-y divide-line-soft">
            {data.trackers.map((t) => (
              <li
                key={t.company}
                className="group flex items-center gap-3.5 px-6 py-3.5 transition hover:bg-canvas/40"
              >
                <span
                  className={`h-2 w-2 flex-none rounded-full ${sevDot[t.severity]}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink">
                    {t.company}
                  </p>
                  <p className="truncate text-[12px] text-ink-mute">
                    {t.category}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wider ${sevText[t.severity]}`}
                >
                  {sevLabel[t.severity]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Permissions */}
      <section className="overflow-hidden rounded-2xl border border-line bg-canvas-soft">
        <header className="space-y-4 border-b border-line-soft p-6">
          <Eyebrow number="03">Permission requests</Eyebrow>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <NumberHeader
              count={data.permissions.filter((p) => p.requested).length}
              label={`of ${data.permissions.length} permissions requested`}
            />
          </div>
        </header>

        <div className="grid grid-cols-2 divide-line-soft sm:grid-cols-4 sm:divide-x">
          {data.permissions.map((p, i) => (
            <div
              key={p.name}
              className={`flex flex-col items-start gap-2 p-5 ${i >= 2 ? "border-t border-line-soft sm:border-t-0" : ""
                } ${i % 2 !== 0 ? "border-l border-line-soft sm:border-l-0" : ""}`}
            >
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ${p.requested
                  ? p.severity === "high"
                    ? "bg-red-50 text-red-700 ring-1 ring-red-100"
                    : "bg-amber-50 text-amber-700 ring-1 ring-amber-100"
                  : "text-ink-mute/40"
                  }`}
              >
                {permIcon(p.name)}
              </div>
              <div>
                <p className="text-[13.5px] font-semibold text-ink">{p.name}</p>
                <p
                  className={`mt-0.5 flex items-center gap-1.5 text-[11px] font-medium ${p.requested ? "text-ink-soft" : "text-ink-mute/60"
                    }`}
                >
                  {p.requested && (
                    <span
                      className={`h-1 w-1 rounded-full ${p.severity === "high" ? "bg-red-500" : "bg-amber-500"
                        }`}
                    />
                  )}
                  {p.requested ? "Requested" : "Not requested"}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}