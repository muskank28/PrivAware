type Tokens = {
  canvas: string; canvasSoft: string; ink: string; inkSoft: string; inkMute: string;
  line: string; lineSoft: string;
  iris50: string; iris100: string; iris200: string; iris300: string; iris400: string;
  iris500: string; iris600: string; iris700: string; iris800: string; iris900: string;
  trackBehavioral: string; trackPolicy: string; trackMerge: string; trackEntry: string;
};

const LIGHT: Tokens = {
  canvas: "#F4F3EE", canvasSoft: "#FAF9F5", ink: "#131A36", inkSoft: "#2A3154", inkMute: "#6B7290",
  line: "#E4E2D8", lineSoft: "#EEEDE5",
  iris50: "#EEF0FB", iris100: "#DDE2F6", iris200: "#BFC8ED", iris300: "#98A4DD", iris400: "#7683CB",
  iris500: "#5B6BB8", iris600: "#4A58A0", iris700: "#3D4886", iris800: "#313A6B", iris900: "#252C53",
  trackBehavioral: "#f37a0a", trackPolicy: "#5b8def", trackMerge: "#8b5cf6", trackEntry: "#64748B",
};

// Dark: cards (canvasSoft) are lighter than the page (canvas), and lines are
// always clearly lighter than both, so edges never merge into the background.
const DARK: Tokens = {
  canvas: "#1E212B", canvasSoft: "#272B38", ink: "#EDEDF0", inkSoft: "#C5C7D3", inkMute: "#959AB0",
  line: "#3F4558", lineSoft: "#323747",
  iris50: "#1B1E33", iris100: "#242A47", iris200: "#333C64", iris300: "#7683CB", iris400: "#8D97D8",
  iris500: "#99A3DE", iris600: "#8B93F0", iris700: "#7c84f3", iris800: "#B9C2ED", iris900: "#EEF0FB",
  trackBehavioral: "#ff9a4d", trackPolicy: "#8fb4ff", trackMerge: "#a78bfa", trackEntry: "#94A3B8",
};

const CSS_VAR: Record<keyof Tokens, string> = {
  canvas: "--color-canvas", canvasSoft: "--color-canvas-soft",
  ink: "--color-ink", inkSoft: "--color-ink-soft", inkMute: "--color-ink-mute",
  line: "--color-line", lineSoft: "--color-line-soft",
  iris50: "--color-iris-50", iris100: "--color-iris-100", iris200: "--color-iris-200",
  iris300: "--color-iris-300", iris400: "--color-iris-400", iris500: "--color-iris-500",
  iris600: "--color-iris-600", iris700: "--color-iris-700", iris800: "--color-iris-800", iris900: "--color-iris-900",
  trackBehavioral: "--track-behavioral", trackPolicy: "--track-policy",
  trackMerge: "--track-merge", trackEntry: "--track-entry",
};

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function rgbToHex(r: number, g: number, b: number) {
  const c = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function lerp(hexA: string, hexB: string, t: number) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
}

type SurfaceKey = "canvas" | "canvasSoft" | "line" | "lineSoft" | "inkMute";
const SURFACE_KEYS: SurfaceKey[] = ["canvas", "canvasSoft", "line", "lineSoft", "inkMute"];

// slider 0 = LIGHT (lightest), slider 50 = LIGHT_DEEP
const LIGHT_DEEP: Pick<Tokens, SurfaceKey> = {
  canvas: "#E8E6DC", canvasSoft: "#F0EFE7", line: "#D2D0C3", lineSoft: "#DCDACE", inkMute: "#5E6584",
};
// slider 51 = DARK_SOFT, slider 100 = DARK (darkest)
const DARK_SOFT: Pick<Tokens, SurfaceKey> = {
  canvas: "#343845", canvasSoft: "#3D4251", line: "#565C70", lineSoft: "#474C5E", inkMute: "#A3A7BB",
};

let switchTimer: number | undefined;

export function applyThemeIntensity(intensity: number) {
  const i = Math.max(0, Math.min(100, intensity));
  const isDark = i > 50;
  const root = document.documentElement;

  root.classList.add("theme-switching");
  window.clearTimeout(switchTimer);
  switchTimer = window.setTimeout(() => root.classList.remove("theme-switching"), 150);

  const base = isDark ? DARK : LIGHT;
  const from: Pick<Tokens, SurfaceKey> = isDark ? DARK_SOFT : LIGHT;
  const to: Pick<Tokens, SurfaceKey> = isDark ? DARK : LIGHT_DEEP;
  const s = isDark ? (i - 51) / 49 : i / 50;

  const resolved: Tokens = { ...base };
  SURFACE_KEYS.forEach((k) => {
    resolved[k] = lerp(from[k], to[k], s);
  });

  (Object.keys(resolved) as (keyof Tokens)[]).forEach((key) => {
    root.style.setProperty(CSS_VAR[key], resolved[key]);
  });
  root.classList.toggle("dark", isDark);
}