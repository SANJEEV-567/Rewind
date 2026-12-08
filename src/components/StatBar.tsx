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
  accentColor,
  helperText,
}: StatBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const useCustomFill = Boolean(accentColor && accentColor !== 'var(--brand-primary)');

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-semibold text-[var(--ink-primary)] truncate">{label}</span>
        <span className="font-bold tabular-nums text-[var(--ink-primary)] shrink-0">
          {valueText}
        </span>
      </div>
      <div
        className="progress-hatched-track h-3.5 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className={`h-full rounded-l-full transition-all duration-300 ${
            useCustomFill ? '' : 'progress-hatched-fill'
          }`}
          style={{
            width: `${clamped}%`,
            ...(useCustomFill ? { backgroundColor: accentColor } : {}),
          }}
        />
      </div>
      {helperText && <p className="text-xs text-[var(--ink-muted)]">{helperText}</p>}
    </div>
  );
}
