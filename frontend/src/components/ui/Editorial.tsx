interface TabIntroProps {
  eyebrow: string;
  title: string;
  description: string;
}

export function TabIntro({ eyebrow, title, description }: TabIntroProps) {
  return (
    <div className="mb-8 flex flex-col gap-3 border-b border-line pb-7 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-xl">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-ink-mute">
          {eyebrow}
        </p>
        <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-ink">
          {title}
        </h2>
        <p className="mt-2 font-serif text-[17px] italic leading-snug text-ink-soft">
          {description}
        </p>
      </div>
      <div className="hidden sm:block">
        <svg
          width="48"
          height="20"
          viewBox="0 0 48 20"
          fill="none"
          className="text-iris-400"
        >
          <path
            d="M2 14 Q 12 2, 24 10 T 46 6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </div>
    </div>
  );
}

interface SectionEyebrowProps {
  index: string;
  label: string;
}

export function SectionEyebrow({ index, label }: SectionEyebrowProps) {
  return (
    <div className="flex items-baseline gap-2.5">
      <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-iris-600">
        {index}
      </span>
      <span className="h-px w-6 bg-line" aria-hidden />
      <span className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-ink-mute">
        {label}
      </span>
    </div>
  );
}
