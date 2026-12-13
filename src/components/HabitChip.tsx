import { Check, Flame, Plus } from 'lucide-react';
import { Habit } from '../types/rewind';

interface HabitChipProps {
  habit: Habit;
  todayValue: number;
  streak: number;
  onIncrement: (habitId: string) => void;
  onResetToday?: (habitId: string) => void;
}

export function HabitChip({
  habit,
  todayValue,
  streak,
  onIncrement,
  onResetToday,
}: HabitChipProps) {
  const isMet = todayValue >= habit.targetPerDay;

  return (
    <div
      className={`flex items-center justify-between gap-3 p-3.5 rounded-[16px] border transition-colors ${
        isMet
          ? 'bg-[var(--success-bg)] border-[var(--mint-border)]'
          : 'bg-[var(--bg-subtle)]/75 border-[var(--border-hairline)] hover:bg-[var(--bg-surface)]'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-[var(--ink-primary)] truncate">{habit.name}</p>
        </div>
        <div className="flex items-center gap-2.5 mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
          <span>
            {todayValue}/{habit.targetPerDay}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-medium text-[var(--q3-ink)]">
            <Flame size={12} aria-hidden="true" />
            <span aria-hidden="true">{streak}d</span>
            <span className="sr-only">{streak}-day streak</span>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {todayValue > 0 && onResetToday && (
          <button
            type="button"
            onClick={() => onResetToday(habit.id)}
            aria-label={`Reset ${habit.name} count for today`}
            className="min-h-[44px] min-w-[44px] px-2 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] rounded-[12px]"
          >
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={() => onIncrement(habit.id)}
          aria-label={isMet ? `${habit.name} goal reached` : `Log progress for ${habit.name}`}
          className={`min-w-[44px] min-h-[44px] rounded-[13px] flex items-center justify-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
            isMet
              ? 'bg-[var(--mint-bg)] text-[var(--mint-ink)] border border-[var(--mint-border)]'
              : 'bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] hover:bg-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]'
          }`}
        >
          {isMet ? <Check size={18} strokeWidth={2.6} /> : <Plus size={18} strokeWidth={2.4} />}
        </button>
      </div>
    </div>
  );
}
