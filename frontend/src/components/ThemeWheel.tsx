import { useRef, useCallback } from "react";

interface ThemeWheelProps {
  value: number; // 0 (lightest light) to 100 (darkest dark)
  onChange: (v: number) => void;
}

// Drag range (degrees, 0 = straight up). Dead zone sits at the bottom.
const START_ANGLE = -135;
const END_ANGLE = 135;
const ANGLE_RANGE = END_ANGLE - START_ANGLE;

// Icon geometry (SVG degrees: 0 = right, 90 = down, clockwise)
const C = 24; // center of the 48x48 viewBox
const R = 16; // ring radius
const SW = 3; // stroke width
const NEEDLE = 90; // needle points down at value 0
const SECTOR_SWEEP = 360; // at value 100 the purple ring is a full circle
const GAP = 25; // gap between the purple sector and the black arc
const ARC_END = 65 + 360; // black arc always ends at the bottom right

function pt(deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [C + R * Math.cos(a), C + R * Math.sin(a)];
}

function rawAngle(cx: number, cy: number, px: number, py: number) {
  let deg = (Math.atan2(py - cy, px - cx) * 180) / Math.PI + 90;
  if (deg > 180) deg -= 360;
  return deg; // -180..180, 0 = straight up
}

const clampAngle = (a: number) => Math.max(START_ANGLE, Math.min(END_ANGLE, a));

export function ThemeWheel({ value, onChange }: ThemeWheelProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const angleRef = useRef(0); // continuous knob angle (never wraps around the bottom)
  const lastRaw = useRef(0);

  const emit = useCallback(
    (angle: number) => {
      onChange(Math.round(((angle - START_ANGLE) / ANGLE_RANGE) * 100));
    },
    [onChange]
  );

  const getRaw = (clientX: number, clientY: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return rawAngle(rect.left + rect.width / 2, rect.top + rect.height / 2, clientX, clientY);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const raw = getRaw(e.clientX, e.clientY);
    lastRaw.current = raw;
    angleRef.current = clampAngle(raw); // bottom-right = dark end, bottom-left = light end
    emit(angleRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    const raw = getRaw(e.clientX, e.clientY);

    // movement since last event, with the +180/-180 wrap at the bottom removed
    let delta = raw - lastRaw.current;
    if (delta > 180) delta -= 360;
    else if (delta < -180) delta += 360;
    lastRaw.current = raw;

    const inRange = raw >= START_ANGLE && raw <= END_ANGLE;
    if (inRange && Math.abs(raw - angleRef.current) < 90) {
      angleRef.current = raw; // normal case: follow the pointer
    } else {
      angleRef.current = clampAngle(angleRef.current + delta); // crossed the bottom: no jump
    }
    emit(angleRef.current);
  };

  const handlePointerUp = () => {
    dragging.current = false;
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") onChange(Math.min(100, value + 5));
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") onChange(Math.max(0, value - 5));
    else if (e.key === "Home") onChange(0);
    else if (e.key === "End") onChange(100);
    else return;
    e.preventDefault();
  };

  // ---- icon morph: needle opens into a sector, closes into a full circle ----
  const t = Math.max(0, Math.min(1, value / 100));
  const sweep = SECTOR_SWEEP * t;
  const sectorEnd = NEEDLE + sweep;
  const isFull = sweep >= 359.5;

  const [nx, ny] = pt(NEEDLE);
  const [sx, sy] = pt(sectorEnd);

  // straight edges of the sector (the needle at 0); fade out in the last 10% so the end is a clean ring
  const edgesD = `M ${nx} ${ny} L ${C} ${C} L ${sx} ${sy}`;
  const edgesOpacity = 1 - Math.max(0, Math.min(1, (t - 0.9) / 0.1));
  const rimD = `M ${nx} ${ny} A ${R} ${R} 0 ${sweep > 180 ? 1 : 0} 1 ${sx} ${sy}`;

  // black arc: starts after the sector, always ends bottom right, vanishes before the end
  const blackSweep = ARC_END - (sectorEnd + GAP);
  const [ax, ay] = pt(sectorEnd + GAP);
  const [bx, by] = pt(ARC_END);
  const blackD = `M ${ax} ${ay} A ${R} ${R} 0 ${blackSweep > 180 ? 1 : 0} 1 ${bx} ${by}`;
  const blackOpacity = Math.max(0, Math.min(1, blackSweep / 25));

  return (
    <svg
      ref={svgRef}
      width={40}
      height={40}
      viewBox="0 0 48 48"
      className="cursor-pointer touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-iris-400"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="slider"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-label="Theme darkness"
    >
      {blackSweep > 1 && (
        <path
          d={blackD}
          fill="none"
          stroke="var(--color-ink)"
          strokeWidth={SW}
          strokeLinecap="round"
          opacity={blackOpacity}
        />
      )}
      {isFull ? (
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--color-iris-600)" strokeWidth={SW} />
      ) : (
        <>
          {sweep > 0.5 && (
            <path d={rimD} fill="none" stroke="var(--color-iris-600)" strokeWidth={SW} strokeLinecap="round" />
          )}
          <path
            d={edgesD}
            fill="none"
            stroke="var(--color-iris-600)"
            strokeWidth={SW}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={edgesOpacity}
          />
        </>
      )}
    </svg>
  );
}