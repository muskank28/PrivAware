export type TabKey = "overview" | "activity" | "policy";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "activity", label: "Activity" },
  { key: "policy", label: "Policy" },
];

export function TabBar({
  active,
  onChange,
}: {
  active: TabKey;
  onChange: (key: TabKey) => void;
}) {
  return (
    <div className="flex items-center gap-1 rounded-full border border-line bg-canvas-soft p-1">
      {TABS.map(({ key, label }) => {
        const isActive = active === key;
        return (
          <button
            key={key}
            onClick={() => onChange(key)}
            className={`flex-1 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition ${
              isActive ? "bg-ink text-canvas-soft" : "text-ink-mute hover:text-ink"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}