interface StatBarProps {
  label: string;
  valueText: string;
  percentage: number;
  accentColor?: string;
  helperText?: string;
}

export function StatBar({
  label,
  valueText,
  percentage,
  accentColor = 'var(--brand-primary)',
  helperText,
}: StatBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-[var(--ink-primary)] truncate">{label}</span>
        <span className="font-semibold tabular-nums text-[var(--ink-primary)] shrink-0">
          {valueText}
        </span>
      </div>
      <div
        className="h-2.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden border border-[var(--border-hairline)]"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${clamped}%`, backgroundColor: accentColor }}
        />
      </div>
      {helperText && <p className="text-xs text-[var(--ink-muted)]">{helperText}</p>}
    </div>
  );
}
