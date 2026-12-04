import { ThemeWheel } from "./ThemeWheel";
import { Shield } from "lucide-react";
import { useThemeIntensity } from "../hooks/useThemeIntensity";

interface NavbarProps {
  activePage?: "scanner" | "howitworks" | "about";
  onNavigate?: (page: "scanner" | "howitworks" | "about") => void;
}

export function Navbar({ activePage = "scanner", onNavigate }: NavbarProps) {
  const { intensity, setIntensity } = useThemeIntensity();
  const navItems: { label: string; page: "scanner" | "howitworks" | "about" | null }[] = [
    { label: "Scanner", page: "scanner" },
    { label: "How it works", page: "howitworks" },
    { label: "API", page: null },
    { label: "About", page: "about" },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-canvas">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <div
          className="flex cursor-pointer items-center gap-2.5"
          onClick={() => onNavigate?.("scanner")}
        >
          <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-canvas-soft shadow-sm">
            <Shield className="h-4 w-4" strokeWidth={2.25} fill="currentColor" fillOpacity={0.15} />
          </div>
          <span className="text-[17px] font-semibold tracking-tight text-ink">
            PrivAware
          </span>
          <span className="rounded-full border border-iris-200 bg-iris-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-iris-700">
            Beta
          </span>
        </div>

        {/* Center nav */}
        <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 md:flex">
          {navItems.map(({ label, page }) => {
            const active = page !== null && activePage === page;
            return (
              <button
                key={label}
                onClick={() => page && onNavigate?.(page)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${active
                  ? "bg-ink/5 text-ink"
                  : "text-ink-mute hover:bg-ink/5 hover:text-ink"
                  } ${!page ? "cursor-default opacity-50" : "cursor-pointer"}`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {/* Theme toggle */}
        <ThemeWheel value={intensity} onChange={setIntensity} />
      </div>
    </header>
  );
}