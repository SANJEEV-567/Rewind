import { useState } from 'react';
import { DAY_SHORT_LABELS, formatRepeatSummary } from '../lib/rewindLogic';
import { RepeatConfigInput } from '../lib/apiClient';
import { RepeatFrequency } from '../types/rewind';

interface RepeatSelectorProps {
  value: RepeatConfigInput | null;
  onChange: (next: RepeatConfigInput | null) => void;
  minEndDate?: string;
  disabled?: boolean;
  defaultDays?: number[];
}

const WEEKDAY_BTNS = [
  { day: 1, short: 'M', full: 'Monday' },
  { day: 2, short: 'T', full: 'Tuesday' },
  { day: 3, short: 'W', full: 'Wednesday' },
  { day: 4, short: 'T', full: 'Thursday' },
  { day: 5, short: 'F', full: 'Friday' },
  { day: 6, short: 'S', full: 'Saturday' },
  { day: 0, short: 'S', full: 'Sunday' },
];

export function RepeatSelector({
  value,
  onChange,
  minEndDate,
  disabled = false,
  defaultDays = [1, 3, 5],
}: RepeatSelectorProps) {
  const [endsOnDateOpen, setEndsOnDateOpen] = useState(Boolean(value?.endDate));
  const freq: RepeatFrequency | 'never' = value?.frequency ?? 'never';
  const days = value?.daysOfWeek ?? [];
  const endDate = value?.endDate ?? null;

  const summary = formatRepeatSummary(freq, days, endDate, false);

  const selectFrequency = (nextFreq: RepeatFrequency | 'never') => {
    if (disabled) return;
    if (nextFreq === 'never') {
      setEndsOnDateOpen(false);
      onChange(null);
      return;
    }
    const nextDays =
      nextFreq === 'custom'
        ? days.length > 0
          ? days
          : defaultDays
        : nextFreq === 'weekdays'
          ? [1, 2, 3, 4, 5]
          : [];
    onChange({
      frequency: nextFreq,
      daysOfWeek: nextDays,
      startDate: value?.startDate,
      endDate: endsOnDateOpen ? endDate : null,
      timeOfDay: value?.timeOfDay ?? null,
    });
  };

  const toggleDay = (day: number) => {
    if (disabled || freq !== 'custom') return;
    const exists = days.includes(day);
    const nextDays = exists ? days.filter((d) => d !== day) : [...days, day];
    // Keep at least one day selected so custom rule always stays valid
    const safeDays = nextDays.length > 0 ? nextDays : [day];
    onChange({
      frequency: 'custom',
      daysOfWeek: safeDays,
      startDate: value?.startDate,
      endDate: endsOnDateOpen ? endDate : null,
      timeOfDay: value?.timeOfDay ?? null,
    });
  };

  const toggleEndMode = (hasEnd: boolean) => {
    if (disabled || !value) return;
    setEndsOnDateOpen(hasEnd);
    onChange({
      ...value,
      endDate: hasEnd ? endDate || minEndDate || new Date().toISOString().slice(0, 10) : null,
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--ink-secondary)]">Repeat</span>
        <span className="text-xs font-medium text-[var(--brand-accent-ink)] tabular-nums truncate">
          {summary}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Repeat frequency">
        {(
          [
            { id: 'never', label: 'Never' },
            { id: 'daily', label: 'Daily' },
            { id: 'weekdays', label: 'Weekdays' },
            { id: 'custom', label: 'Custom' },
          ] as const
        ).map((opt) => {
          const active = freq === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => selectFrequency(opt.id)}
              className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 ${
                active
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {freq === 'custom' && (
        <div className="grid grid-cols-7 gap-1 pt-0.5" role="group" aria-label="Custom repeat days">
          {WEEKDAY_BTNS.map((d) => {
            const active = days.includes(d.day);
            return (
              <button
                key={d.day}
                type="button"
                aria-label={d.full}
                title={DAY_SHORT_LABELS[d.day]}
                aria-pressed={active}
                disabled={disabled}
                onClick={() => toggleDay(d.day)}
                className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors disabled:opacity-50 ${
                  active
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {d.short}
              </button>
            );
          })}
        </div>
      )}

      {freq !== 'never' && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="text-xs font-semibold text-[var(--ink-secondary)]">Ends</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => toggleEndMode(false)}
            className={`min-h-[44px] px-3 rounded-full border text-xs font-semibold transition-colors disabled:opacity-50 ${
              !endsOnDateOpen
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
            }`}
          >
            Never
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => toggleEndMode(true)}
            className={`min-h-[44px] px-3 rounded-full border text-xs font-semibold transition-colors disabled:opacity-50 ${
              endsOnDateOpen
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
            }`}
          >
            On date
          </button>
          {endsOnDateOpen && (
            <input
              type="date"
              aria-label="Repeat end date"
              min={minEndDate}
              disabled={disabled}
              value={endDate ?? ''}
              onChange={(e) =>
                value &&
                onChange({
                  ...value,
                  endDate: e.target.value || null,
                })
              }
              className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)]"
            />
          )}
        </div>
      )}
    </div>
  );
}
