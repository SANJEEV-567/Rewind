import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  Flame,
  MoonStar,
  Plus,
  Star,
  X,
} from 'lucide-react';
import { HabitChip } from '../components/HabitChip';
import { Logo } from '../components/Logo';
import { PomodoroTimer } from '../components/PomodoroTimer';
import { ScoreRing } from '../components/ScoreRing';
import { StatBar } from '../components/StatBar';
import { TaskCard } from '../components/TaskCard';
import { PomodoroController } from '../hooks/usePomodoroController';
import {
  calculateDailyScore,
  calculateForgivingStreak,
  calculateLoggedMinutes,
  computeOverloadSummary,
  getSmartNudges,
  toDateKey,
} from '../lib/rewindLogic';
import { Quadrant, RewindStoreState, RoutePath, Task } from '../types/rewind';

interface TodayPageProps {
  state: RewindStoreState;
  searchQuery: string;
  activeTimerTask: Task | null;
  timerController: PomodoroController;
  onToggleTaskDone: (taskId: string) => void;
  onMoveQuadrant: (taskId: string, quadrant: Quadrant) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleTop3: (taskId: string) => void;
  onStartFocus: (task: Task) => void;
  onClearFocus: () => void;
  onIncrementHabit: (habitId: string) => void;
  onResetHabitToday: (habitId: string) => void;
  onOpenQuickAdd: (quadrant?: Quadrant) => void;
  onNavigate: (route: RoutePath) => void;
}

export function TodayPage({
  state,
  searchQuery,
  activeTimerTask,
  timerController,
  onToggleTaskDone,
  onMoveQuadrant,
  onDeleteTask,
  onToggleTop3,
  onStartFocus,
  onClearFocus,
  onIncrementHabit,
  onResetHabitToday,
  onOpenQuickAdd,
  onNavigate,
}: TodayPageProps) {
  const [doNowOnly, setDoNowOnly] = useState(true);
  const [showAllQ1, setShowAllQ1] = useState(false);
  const [showDoneTasks, setShowDoneTasks] = useState(false);
  const [quadrantFilter, setQuadrantFilter] = useState<'ALL' | Quadrant>('ALL');
  const [dismissedNudges, setDismissedNudges] = useState<string[]>([]);

  const todayKey = toDateKey(new Date());
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const nonDeletedTasks = state.tasks.filter((t) => {
    if (t.status === 'deleted') return false;
    if (normalizedQuery) {
      return (
        t.title.toLowerCase().includes(normalizedQuery) ||
        t.notes.toLowerCase().includes(normalizedQuery)
      );
    }
    return true;
  });

  const activeTasks = nonDeletedTasks.filter((t) => t.status === 'todo' || t.status === 'carried');
  const doneTasks = nonDeletedTasks.filter((t) => t.status === 'done');

  const q1Active = activeTasks.filter((t) => t.quadrant === 'Q1');
  const q2Active = activeTasks.filter((t) => t.quadrant === 'Q2');
  const q3Active = activeTasks.filter((t) => t.quadrant === 'Q3');
  const q4Active = activeTasks.filter((t) => t.quadrant === 'Q4');

  // Product Rule: Max 3 "Do now" (Q1) tasks shown by default; Do Now mode shows Q1 (<=3) + ONE Q2 task
  const visibleQ1 = showAllQ1 || !doNowOnly ? q1Active : q1Active.slice(0, 3);
  const visibleQ2 = doNowOnly && quadrantFilter === 'ALL' ? q2Active.slice(0, 1) : q2Active;
  const hiddenQ1Count = Math.max(0, q1Active.length - 3);

  const top3Ids = state.profile.top3TaskIds ?? [];
  const top3Tasks = activeTasks.filter((t) => top3Ids.includes(t.id)).slice(0, 3);

  const scoreData = calculateDailyScore({
    tasks: state.tasks,
    habits: state.habits,
    habitLogs: state.habitLogs,
    reviews: state.reviews,
    dateKey: todayKey,
  });

  const overload = computeOverloadSummary(state.tasks, state.profile.dailyAvailableHours ?? 6);
  const allNudges = getSmartNudges(state.tasks).filter((n) => !dismissedNudges.includes(n.id));
  const activeNudge = allNudges[0] ?? null;

  const bestStreak = state.habits.reduce(
    (max, h) => Math.max(max, calculateForgivingStreak(h, state.habitLogs)),
    0
  );

  const getTodayHabitVal = (habitId: string) =>
    state.habitLogs.find((l) => l.habitId === habitId && l.date === todayKey)?.value ?? 0;

  const todayMinutesLogged = calculateLoggedMinutes(state.timeLogs, todayKey);
  const plannedHoursText = (overload.plannedMinutes / 60).toFixed(1).replace(/\.0$/, '');
  const availHoursText = (overload.availableMinutes / 60).toFixed(1).replace(/\.0$/, '');

  const totalTasksCount = activeTasks.length + doneTasks.length;
  const donePct = totalTasksCount > 0 ? Math.round((doneTasks.length / totalTasksCount) * 100) : 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Main Today Column ("My tasks" Bento panel) */}
        <div className="lg:col-span-6 min-w-0 space-y-4 sm:space-y-5">
          <section className="bento-panel p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  {new Date().toLocaleDateString('en-US', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                </p>
                <h1 className="fluid-h1 font-bold tracking-tight text-[var(--ink-primary)] mt-0.5">
                  Today&apos;s Focus
                </h1>
                <p className="text-sm text-[var(--ink-secondary)] mt-1">
                  What&apos;s one important-but-not-urgent thing you&apos;ll do today?
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenQuickAdd('Q2')}
                aria-label="Create task in Today"
                className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] flex items-center justify-center shrink-0 transition-colors"
              >
                <Plus size={18} strokeWidth={2.2} />
              </button>
            </div>

            {/* Hatched progress bar matching reference task bar */}
            {totalTasksCount > 0 && (
              <StatBar
                label="Today's completion"
                valueText={`${doneTasks.length}/${totalTasksCount} done`}
                percentage={donePct}
              />
            )}

            {/* Do Now Mode + Full-Pill Quadrant Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {(
                  [
                    { id: 'ALL', label: `All ${activeTasks.length}` },
                    { id: 'Q1', label: `Q1 ${q1Active.length}` },
                    { id: 'Q2', label: `Q2 ${q2Active.length}` },
                    { id: 'Q3', label: `Q3 ${q3Active.length}` },
                    { id: 'Q4', label: `Q4 ${q4Active.length}` },
                  ] as const
                ).map((tab) => {
                  const active = quadrantFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setQuadrantFilter(tab.id);
                        if (tab.id !== 'ALL') setDoNowOnly(false);
                      }}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] tabular-nums transition-colors ${
                        active
                          ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] shadow-xs'
                          : 'bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setDoNowOnly((prev) => !prev)}
                className="px-3.5 py-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] min-h-[44px]"
              >
                {doNowOnly ? 'Show all tasks' : 'Do Now mode (Q1 + 1 Q2)'}
              </button>
            </div>

            {/* Top-3 Priority Picker Strip */}
            <div className="rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                  <Star size={14} className="text-[var(--q3-accent)]" />
                  Top-3 Priorities Today ({top3Tasks.length}/3)
                </span>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  Tap star on any task to pin
                </span>
              </div>
              {top3Tasks.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  No Top-3 pinned yet — tap the star icon on up to 3 high-impact tasks below.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {top3Tasks.map((t) => (
                    <span
                      key={t.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] max-w-full min-w-0"
                    >
                      <span className="font-bold text-[var(--brand-accent-ink)] shrink-0">{t.quadrant}</span>
                      <span className="truncate">{t.title}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Overload Warning */}
            {overload.isOverloaded && (
              <div className="rounded-[18px] bg-[var(--q3-bg)] border border-[var(--q3-border)] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--q3-ink)]">
                    You planned {plannedHoursText}h in a {availHoursText}h day. Move something?
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/plan')}
                    className="min-h-[44px] px-1 text-xs font-semibold text-[var(--ink-primary)] hover:underline"
                  >
                    Open Day Planner
                  </button>
                </div>
                {overload.suggestedMoves.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {overload.suggestedMoves.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onDeleteTask(t.id)}
                        className="px-3 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--brand-primary)] min-h-[44px]"
                      >
                        Drop {t.quadrant}: &ldquo;{t.title.slice(0, 24)}&rdquo;
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Q2 Daily Prompt Banner */}
            {q2Active.length === 0 && (
              <div className="rounded-[18px] bg-[var(--q2-bg)] border border-[var(--q2-border)] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <CalendarClock size={20} className="text-[var(--q2-ink)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--q2-ink)]">
                      Schedule one Q2 task today
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Important, non-urgent work is what breaks the firefighting cycle.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenQuickAdd('Q2')}
                  className="px-4 py-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px] shrink-0"
                >
                  + Add Q2 Task
                </button>
              </div>
            )}

            {/* Active Task Sections */}
            {activeTasks.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-3 border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 rounded-[18px]">
                <div className="flex justify-center">
                  <Logo variant="mark" size="md" decorative />
                </div>
                <p className="text-sm font-semibold text-[var(--ink-primary)]">
                  {normalizedQuery
                    ? `No active tasks match "${searchQuery}".`
                    : 'Your active queue is clear.'}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenQuickAdd('Q2')}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[44px]"
                >
                  <Plus size={16} />
                  Add Q2 Task
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {(quadrantFilter === 'ALL' || quadrantFilter === 'Q1') && q1Active.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--q1-ink)]">
                        Q1 · Do Now (Max 3 Focused)
                      </h2>
                      {hiddenQ1Count > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAllQ1((prev) => !prev)}
                          className="min-h-[44px] px-1 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline"
                        >
                          {showAllQ1 ? 'Show top 3' : `+${hiddenQ1Count} more Q1`}
                        </button>
                      )}
                    </div>
                    <div className="space-y-2.5">
                      {visibleQ1.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          isTop3={top3Ids.includes(task.id)}
                          onToggleTop3={onToggleTop3}
                          activeTimerTaskId={activeTimerTask?.id}
                          onToggleDone={onToggleTaskDone}
                          onMoveQuadrant={onMoveQuadrant}
                          onDelete={onDeleteTask}
                          onStartFocus={onStartFocus}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {(quadrantFilter === 'ALL' || quadrantFilter === 'Q2') && q2Active.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--q2-ink)]">
                        Q2 · Schedule ({doNowOnly && quadrantFilter === 'ALL' ? '1 Highlighted' : 'All'})
                      </h2>
                      <div className="flex items-center gap-3">
                        {doNowOnly && q2Active.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDoNowOnly(false)}
                            className="min-h-[44px] px-1 text-xs font-semibold text-[var(--ink-secondary)] hover:underline"
                          >
                            Show all ({q2Active.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenQuickAdd('Q2')}
                          className="min-h-[44px] px-1 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline"
                        >
                          + Add Q2
                        </button>
                      </div>
                    </div>
                    <div className="space-y-2.5">
                      {visibleQ2.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          isTop3={top3Ids.includes(task.id)}
                          onToggleTop3={onToggleTop3}
                          activeTimerTaskId={activeTimerTask?.id}
                          onToggleDone={onToggleTaskDone}
                          onMoveQuadrant={onMoveQuadrant}
                          onDelete={onDeleteTask}
                          onStartFocus={onStartFocus}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {(!doNowOnly || quadrantFilter === 'Q3') &&
                  (quadrantFilter === 'ALL' || quadrantFilter === 'Q3') &&
                  q3Active.length > 0 && (
                    <div className="space-y-2.5">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--q3-ink)]">
                        Q3 · Minimize or Delegate
                      </h2>
                      <div className="space-y-2.5">
                        {q3Active.map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            isTop3={top3Ids.includes(task.id)}
                            onToggleTop3={onToggleTop3}
                            activeTimerTaskId={activeTimerTask?.id}
                            onToggleDone={onToggleTaskDone}
                            onMoveQuadrant={onMoveQuadrant}
                            onDelete={onDeleteTask}
                            onStartFocus={onStartFocus}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                {(!doNowOnly || quadrantFilter === 'Q4') &&
                  (quadrantFilter === 'ALL' || quadrantFilter === 'Q4') &&
                  q4Active.length > 0 && (
                    <div className="space-y-2.5">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--q4-ink)]">
                        Q4 · Delete Guilt-Free
                      </h2>
                      <div className="space-y-2.5">
                        {q4Active.map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            isTop3={top3Ids.includes(task.id)}
                            onToggleTop3={onToggleTop3}
                            activeTimerTaskId={activeTimerTask?.id}
                            onToggleDone={onToggleTaskDone}
                            onMoveQuadrant={onMoveQuadrant}
                            onDelete={onDeleteTask}
                            onStartFocus={onStartFocus}
                          />
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            )}

            {/* Completed Today Toggle */}
            {doneTasks.length > 0 && (
              <div className="pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setShowDoneTasks((prev) => !prev)}
                  className="min-h-[44px] px-1 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  {showDoneTasks ? 'Hide' : 'Show'} completed tasks ({doneTasks.length})
                </button>
                {showDoneTasks && (
                  <div className="mt-3 space-y-2">
                    {doneTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onToggleDone={onToggleTaskDone}
                        onMoveQuadrant={onMoveQuadrant}
                        onDelete={onDeleteTask}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Rail (Two-up Reference Highlight Bento Cards + Pomodoro + Habits) */}
        <aside className="lg:col-span-6 min-w-0 space-y-4 sm:space-y-5">
          {/* Two-up Highlight Bento Cards (Mint Green Daily Score + Soft Lavender Night Review/Streak) */}
          <section className="bento-panel p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">Daily Pulse</h2>
              <button
                type="button"
                onClick={() => onNavigate('/matrix')}
                className="inline-flex items-center gap-1 min-h-[44px] px-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline"
              >
                Open Matrix
                <ArrowUpRight size={14} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Signature Mint Green Card: Daily Score */}
              <div className="rounded-[20px] bg-[var(--mint-bg)] border border-[var(--mint-border)] text-[var(--mint-ink)] p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold leading-snug">Daily Score</p>
                    <p className="text-xs opacity-85 mt-0.5 tabular-nums">
                      {q2Active.length} Q2 focus · {doneTasks.length} done
                    </p>
                  </div>
                  <ScoreRing score={scoreData.score} size={74} label="Score" />
                </div>
                <p className="text-[11px] font-medium opacity-85 leading-relaxed">
                  {state.tasks.length === 0 && state.habits.length === 0 && !scoreData.reviewDone
                    ? 'Add a task, habit, or review to track your score'
                    : `Q1/Q2 tasks + ${scoreData.habitsMet}/${state.habits.length} habits + ${
                        scoreData.reviewDone ? 'review done' : 'review pending'
                      }`}
                </p>
              </div>

              {/* Signature Soft Lavender Card: Night Review / Forgiving Streak */}
              <button
                type="button"
                onClick={() => onNavigate(scoreData.reviewDone ? '/habits' : '/review')}
                className="rounded-[20px] bg-[var(--lavender-bg)] border border-[var(--lavender-border)] text-[var(--lavender-card-ink)] p-4 text-left flex flex-col justify-between gap-3 hover:brightness-[0.98] transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-[13px] bg-[var(--bg-surface)]/85 text-[var(--ink-primary)] flex items-center justify-center shrink-0">
                    {scoreData.reviewDone ? <Flame size={20} /> : <MoonStar size={19} />}
                  </div>
                  <ChevronRight size={18} className="opacity-80 shrink-0 mt-1" />
                </div>
                <div>
                  <p className="text-sm font-bold tabular-nums leading-snug">
                    {scoreData.reviewDone
                      ? `${bestStreak} Day Forgiving Streak`
                      : '30-Second Night Review'}
                  </p>
                  <p className="text-xs opacity-90 mt-1 leading-relaxed">
                    {scoreData.reviewDone
                      ? 'One missed day never resets your progress to zero.'
                      : 'Close your day honestly (+15 Daily Score).'}
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Smart Nudge: One at a time, dismissible */}
          {activeNudge && (
            <section className="bento-panel p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={17} className="text-[var(--q3-accent)]" />
                  <h2 className="text-sm font-bold text-[var(--ink-primary)]">Smart Planning Nudge</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedNudges((prev) => [...prev, activeNudge.id])}
                  aria-label="Dismiss nudge"
                  className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="p-3.5 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed flex-1">
                  {activeNudge.message}
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  {activeNudge.id === 'q4-delete' && q4Active[0] && (
                    <button
                      type="button"
                      onClick={() => onDeleteTask(q4Active[0].id)}
                      className="px-3 py-1.5 rounded-full bg-[var(--q1-bg)] text-[var(--q1-ink)] text-xs font-semibold min-h-[44px]"
                    >
                      Delete &ldquo;{q4Active[0].title.slice(0, 16)}&rdquo;
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      activeNudge.id === 'q2-empty'
                        ? onOpenQuickAdd('Q2')
                        : onNavigate(activeNudge.targetRoute)
                    }
                    className="min-h-[44px] px-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline whitespace-nowrap"
                  >
                    {activeNudge.ctaLabel}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Pomodoro Focus Timer */}
          <PomodoroTimer
            variant="compact"
            controller={timerController}
            todayMinutesLogged={todayMinutesLogged}
            onClearTask={onClearFocus}
          />

          {/* Compact Habits Today */}
          <section className="bento-panel p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--ink-primary)]">Daily Habits</h2>
                <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {scoreData.habitsMet}/{state.habits.length} completed today · forgiving streaks
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/habits')}
                className="min-h-[44px] px-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)]"
              >
                Dots &amp; Sleep
              </button>
            </div>

            {state.habits.length === 0 ? (
              <div className="py-6 px-4 text-center space-y-2.5 border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 rounded-[18px]">
                <p className="text-xs text-[var(--ink-muted)]">
                  No habits tracked yet. Missing one day pauses your streak instead of zeroing.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/habits')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] text-xs font-semibold min-h-[44px]"
                >
                  <Plus size={14} />
                  Add your first habit
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {state.habits.map((habit) => (
                  <HabitChip
                    key={habit.id}
                    habit={habit}
                    todayValue={getTodayHabitVal(habit.id)}
                    streak={calculateForgivingStreak(habit, state.habitLogs)}
                    onIncrement={onIncrementHabit}
                    onResetToday={onResetHabitToday}
                  />
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
