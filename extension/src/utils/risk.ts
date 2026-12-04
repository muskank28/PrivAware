export interface RiskInfo {
  stroke: string;
  glow: string;
  text: string;
  pillBg: string;
  pillRing: string;
  label: string;
}

export function getRiskColor(score: number): RiskInfo {
  if (score <= 35)
    return {
      stroke: "#16A34A",
      glow: "rgba(22,163,74,0.15)",
      text: "text-emerald-700 dark:text-emerald-300",
      pillBg: "bg-emerald-50 dark:bg-emerald-500/15",
      pillRing: "ring-emerald-200 dark:ring-emerald-400/30",
      label: "Low Risk",
    };
  if (score <= 65)
    return {
      stroke: "#D97706",
      glow: "rgba(217,119,6,0.15)",
      text: "text-amber-700 dark:text-amber-300",
      pillBg: "bg-amber-50 dark:bg-amber-500/15",
      pillRing: "ring-amber-200 dark:ring-amber-400/30",
      label: "Moderate Risk",
    };
  return {
    stroke: "#DC2626",
    glow: "rgba(220,38,38,0.15)",
    text: "text-red-700 dark:text-red-300",
    pillBg: "bg-red-50 dark:bg-red-500/15",
    pillRing: "ring-red-200 dark:ring-red-400/30",
    label: "High Risk",
  };
}