import { useState } from 'react';
import { ArrowRight, Check, Moon, Plus, Trash2 } from 'lucide-react';
import { HabitChip } from '../components/HabitChip';
import { Logo } from '../components/Logo';
import {
  calculateForgivingStreak,
  getWeekDateKeys,
  toDateKey,
} from '../lib/rewindLogic';
import { RewindStoreState, RoutePath } from '../types/rewind';

interface HabitsPageProps {
  state: RewindStoreState;
  onIncrementHabit: (habitId: string) => void;
  onResetHabitToday: (habitId: string) => void;
  onCycleHabitLogDate: (habitId: string, dateKey: string) => void;
  onCreateHabit: (name: string, targetPerDay: number) => void;
  onDeleteHabit: (habitId: string) => void;
  onSaveSleepLog: (date: string, bedtime: string, hours: number) => void;
  onNavigate: (route: RoutePath) => void;
}

export function HabitsPage({
  state,
  onIncrementHabit,
  onResetHabitToday,
  onCycleHabitLogDate,
  onCreateHabit,
  onDeleteHabit,
  onSaveSleepLog,
  onNavigate,
}: HabitsPageProps) {
  const [name, setName] = useState('');
  const [target, setTarget] = useState(1);

  const todayKey = toDateKey(new Date());
  const existingSleep = state.sleepLogs.find((s) => s.date === todayKey);
  const [bedtime, setBedtime] = useState(existingSleep?.bedtime ?? '23:00');
  const [sleepHours, setSleepHours] = useState(existingSleep?.hours ?? 7.5);
  const [sleepSaved, setSleepSaved] = useState(false);

  const week = getWeekDateKeys(new Date());

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreateHabit(trimmed, target);
    setName('');
    setTarget(1);
  };

  const handleSleepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSleepLog(todayKey, bedtime, sleepHours);
    setSleepSaved(true);
    window.setTimeout(() => setSleepSaved(false), 2000);
  };

  const getCellVisual = (value: number, goal: number) => {
    if (value >= goal) {
      return { bg: 'bg-[var(--mint-bg)] border border-[var(--mint-border)] text-[var(--mint-ink)]', label: 'Done' };
    }
    if (value > 0) {
      return { bg: 'bg-[var(--pill-todo-bg)] border border-[var(--q2-border)] text-[var(--pill-todo-ink)]', label: 'Partial' };
    }
    return { bg: 'bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-muted)]', label: 'No data' };
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Weekly Dots / Habit Heatmap */}
      <section className="lg:col-span-7 bento-panel p-5 sm:p-6 space-y-5">
        <div>
          <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Habits &amp; Sleep</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Forgiving streaks: a single missed day pauses your streak instead of resetting to zero.
          </p>
        </div>

        {state.habits.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-3 border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 rounded-[18px]">
            <div className="flex justify-center">
              <Logo variant="mark" size="md" decorative />
            </div>
            <p className="text-sm font-bold text-[var(--ink-primary)]">
              No daily habits tracked yet
            </p>
            <p className="text-xs text-[var(--ink-secondary)] max-w-sm mx-auto">
              Start with one small anchor habit (like 15 pages of reading or 2.5L water). Missing a busy day never breaks your streak.
            </p>
            <button
              type="button"
              onClick={() => onCreateHabit('Deep work block (45m)', 1)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
            >
              <Plus size={15} />
              Add Starter Habit (45m Deep Work)
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[440px]">
              <div className="grid grid-cols-[140px_repeat(7,minmax(0,1fr))_36px] gap-2 mb-2.5 items-center">
                <div />
                {week.map((d) => (
                  <div
                    key={d.key}
                    className="text-center text-xs font-semibold text-[var(--ink-muted)] tabular-nums"
                  >
                    {d.label}
                  </div>
                ))}
                <div />
              </div>

              <div className="space-y-2.5">
                {state.habits.map((habit) => (
                  <div
                    key={habit.id}
                    className="grid grid-cols-[120px_repeat(7,minmax(0,1fr))_44px] gap-2 items-center"
                  >
                    <span className="text-xs sm:text-sm font-medium text-[var(--ink-primary)] truncate pr-2">
                      {habit.name}
                    </span>

                    {week.map((day) => {
                      const logVal =
                        state.habitLogs.find((l) => l.habitId === habit.id && l.date === day.key)
                          ?.value ?? 0;
                      const vis = getCellVisual(logVal, habit.targetPerDay);
                      return (
                        <button
                          key={`${habit.id}-${day.key}`}
                          type="button"
                          onClick={() => onCycleHabitLogDate(habit.id, day.key)}
                          aria-label={`${habit.name} on ${day.label}: ${logVal}/${habit.targetPerDay}`}
                          className={`h-11 rounded-full text-[11px] font-semibold tabular-nums transition-transform active:scale-95 ${vis.bg}`}
                        >
                          {logVal > 0 ? `${logVal}/${habit.targetPerDay}` : '·'}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => onDeleteHabit(habit.id)}
                      aria-label={`Delete habit ${habit.name}`}
                      className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-red-600 hover:bg-[var(--q1-bg)]"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-5 pt-4 border-t border-[var(--border-hairline)] flex flex-wrap items-center gap-5 text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-[var(--mint-bg)] border border-[var(--mint-border)] inline-block" />
                  Done
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-[var(--pill-todo-bg)] border border-[var(--q2-border)] inline-block" />
                  Partial
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] inline-block" />
                  Paused / not logged
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Right Column: Today's Check-In + Sleep Logger + Create Habit */}
      <aside className="lg:col-span-5 space-y-5">
        <section className="bento-panel p-5 space-y-3.5">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Today&apos;s Check-In</h2>
          {state.habits.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              Create your first habit below to start tracking daily check-ins.
            </p>
          ) : (
            <div className="space-y-2.5">
              {state.habits.map((habit) => {
                const val =
                  state.habitLogs.find((l) => l.habitId === habit.id && l.date === todayKey)
                    ?.value ?? 0;
                return (
                  <HabitChip
                    key={habit.id}
                    habit={habit}
                    todayValue={val}
                    streak={calculateForgivingStreak(habit, state.habitLogs)}
                    onIncrement={onIncrementHabit}
                    onResetToday={onResetHabitToday}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Sleep Time Logger linked to Insights */}
        <form
          onSubmit={handleSleepSubmit}
          className="bento-panel p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Moon size={16} className="text-[var(--brand-accent-ink)]" />
              <h2 className="text-base font-bold text-[var(--ink-primary)]">Last Night&apos;s Sleep</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/insights')}
              className="min-h-[44px] px-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline"
            >
              See Insights
              <ArrowRight size={13} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sleep-bedtime" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Bedtime
              </label>
              <input
                id="sleep-bedtime"
                type="time"
                value={bedtime}
                onChange={(e) => setBedtime(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="sleep-hours" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Hours slept
              </label>
              <input
                id="sleep-hours"
                type="number"
                step="0.5"
                min="0"
                max="16"
                value={sleepHours}
                onChange={(e) => setSleepHours(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base tabular-nums"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="px-4 py-2.5 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
            >
              Save Sleep Log
            </button>
            {sleepSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success-ink)]">
                <Check size={14} />
                Logged for Insights
              </span>
            )}
          </div>
        </form>

        <form
          onSubmit={handleAdd}
          className="bento-panel p-5 space-y-4"
        >
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Create Custom Habit</h2>
          <div>
            <label htmlFor="new-habit-name" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
              Habit Name
            </label>
            <input
              id="new-habit-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Read 15 pages"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <div>
            <label htmlFor="new-habit-target" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
              Daily Target Count
            </label>
            <input
              id="new-habit-target"
              type="number"
              min={1}
              max={10}
              value={target}
              onChange={(e) => setTarget(Math.max(1, Math.min(10, Number(e.target.value))))}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base tabular-nums text-[var(--ink-primary)]"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <Plus size={16} />
            Add Habit
          </button>
        </form>
      </aside>
    </div>
  );
}
