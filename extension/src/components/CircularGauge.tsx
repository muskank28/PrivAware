import { useEffect, useState } from "react";
import { getRiskColor } from "../utils/risk";

export function CircularGauge({ score }: { score: number }) {
  const [display, setDisplay] = useState(0);
  const risk = getRiskColor(score);

  useEffect(() => {
    let raf: number;
    const start = performance.now();
    const duration = 700;
    const animate = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(score * eased));
      if (t < 1) raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [score]);

  const size = 140;
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (display / 100) * circumference;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <div className="absolute inset-4 rounded-full blur-xl" style={{ background: risk.glow }} />
      <svg width={size} height={size} className="relative -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          fill="none"
          style={{ stroke: "var(--line)" }}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={risk.stroke}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 60ms linear" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tabular-nums text-ink">{display}</span>
        <span className="text-[9px] font-medium uppercase tracking-wider text-ink-mute mt-0.5">
          out of 100
        </span>
      </div>
    </div>
  );
}