import { useEffect, useState } from "react";
import { applyThemeIntensity } from "../lib/theme";

function getInitial(): number {
  const saved = localStorage.getItem("themeIntensity");
  if (saved !== null) {
    const n = Number(saved);
    if (!Number.isNaN(n)) return n;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? 100 : 0;
}

export function useThemeIntensity() {
  const [intensity, setIntensity] = useState<number>(getInitial);

  useEffect(() => {
    applyThemeIntensity(intensity);
    localStorage.setItem("themeIntensity", String(intensity));
  }, [intensity]);

  return { intensity, setIntensity };
}