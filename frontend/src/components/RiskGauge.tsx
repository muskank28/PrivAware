import { useEffect, useState } from "react";

interface RiskGaugeProps {
  score: number;
}

function getRiskColor(score: number) {
  if (score <= 35)
    return {
      stroke: "#16A34A",
      glow: "rgba(22,163,74,0.15)",
      text: "text-emerald-700",
      pillBg: "bg-emerald-50",
      pillRing: "ring-emerald-200",
      label: "Low Risk",
    };
  if (score <= 65)
    return {
      stroke: "#D97706",
      glow: "rgba(217,119,6,0.15)",
      text: "text-amber-700",
      pillBg: "bg-amber-50",
      pillRing: "ring-amber-200",
      label: "Moderate Risk",
    };
  return {
    stroke: "#DC2626",
    glow: "rgba(220,38,38,0.15)",
    text: "text-red-700",
    pillBg: "bg-red-50",
    pillRing: "ring-red-200",
    label: "High Risk",
  };
}

export function RiskGauge({ score }: RiskGaugeProps) {
  const [displayScore, setDisplayScore] = useState(0);
  const color = getRiskColor(score);

  useEffect(() => {
    let raf: number;
    const start = performance.now();
    const duration = 1100;
    const animate = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(score * eased));
      if (t < 1) raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [score]);

  const size = 240;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (displayScore / 100) * circumference;

  return (
    <div className="relative flex flex-col items-center">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink-mute">
        Risk Score
      </p>

      <div className="relative mt-3" style={{ width: size, height: size }}>
        {/* Soft glow underneath */}
        <div
          className="absolute inset-6 rounded-full blur-2xl"
          style={{ background: color.glow }}
        />

        <svg width={size} height={size} className="relative -rotate-90">
          {/* tick marks */}
          {Array.from({ length: 40 }).map((_, i) => {
            const angle = (i / 40) * 2 * Math.PI;
            const inner = radius + stroke / 2 + 6;
            const outer = inner + 4;
            const cx = size / 2;
            const cy = size / 2;
            const x1 = cx + inner * Math.cos(angle);
            const y1 = cy + inner * Math.sin(angle);
            const x2 = cx + outer * Math.cos(angle);
            const y2 = cy + outer * Math.sin(angle);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#D7D5CC"
                strokeWidth="1"
              />
            );
          })}

          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#E8E7DF"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color.stroke}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 60ms linear" }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[68px] font-semibold leading-none tracking-tight tabular-nums text-ink">
            {displayScore}
          </span>
          <span className="mt-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-mute">
            out of 100
          </span>
        </div>
      </div>

      <div
        className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${color.pillBg} ${color.pillRing} ${color.text}`}
      >
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ background: color.stroke }}
        />
        {color.label}
      </div>
    </div>
  );
}
