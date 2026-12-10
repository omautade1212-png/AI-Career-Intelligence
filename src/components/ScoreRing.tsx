interface ScoreRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  accentColor?: 'indigo' | 'violet' | 'emerald';
  label: string;
}

export function ScoreRing({
  score,
  size = 96,
  strokeWidth = 8,
  accentColor = 'indigo',
  label,
}: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeClass =
    accentColor === 'emerald'
      ? 'stroke-emerald-600'
      : accentColor === 'violet'
        ? 'stroke-violet-600'
        : 'stroke-indigo-600';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${clamped} out of 100`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-100"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${strokeClass} transition-all duration-500`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums leading-none">
          {clamped}
        </span>
        <span className="text-[11px] font-medium text-slate-500 tabular-nums mt-0.5">
          / 100
        </span>
      </div>
    </div>
  );
}
