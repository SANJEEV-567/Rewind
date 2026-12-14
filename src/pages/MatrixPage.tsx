import { useEffect, useState } from 'react';
import { HelpCircle, LayoutGrid, List, X } from 'lucide-react';
import { InfoTip } from '../components/InfoTip';
import { QuadrantCard } from '../components/QuadrantCard';
import { QuadrantExplainerModal } from '../components/QuadrantExplainerModal';
import { StatBar } from '../components/StatBar';
import { TaskCard } from '../components/TaskCard';
import { computeWeeklyReport, QUADRANT_META } from '../lib/rewindLogic';
import { Quadrant, RewindStoreState, Task } from '../types/rewind';

interface MatrixPageProps {
  state: RewindStoreState;
  activeTimerTask: Task | null;
  onToggleTaskDone: (taskId: string) => void;
  onMoveQuadrant: (taskId: string, quadrant: Quadrant) => void;
  onDeleteTask: (taskId: string) => void;
  onEditTask: (task: Task) => void;
  onSkipToday: (taskId: string) => void;
  onStartFocus: (task: Task) => void;
  onOpenQuickAdd: (quadrant: Quadrant) => void;
}

export function MatrixPage({
  state,
  activeTimerTask,
  onToggleTaskDone,
  onMoveQuadrant,
  onDeleteTask,
  onEditTask,
  onSkipToday,
  onStartFocus,
  onOpenQuickAdd,
}: MatrixPageProps) {
  const [focusedQuadrant, setFocusedQuadrant] = useState<Quadrant | null>(null);
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [hintDismissed, setHintDismissed] = useState(() => {
    try {
      return localStorage.getItem('rewind_matrix_hint_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const dismissHint = () => {
    setHintDismissed(true);
    try {
      localStorage.setItem('rewind_matrix_hint_dismissed', '1');
    } catch {
      // Ignore storage error
    }
  };

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<Quadrant>;
      setFocusedQuadrant(custom.detail);
      window.setTimeout(() => setFocusedQuadrant(null), 1600);
    };
    window.addEventListener('rewind:focus-quadrant', handler);
    return () => window.removeEventListener('rewind:focus-quadrant', handler);
  }, []);

  const active = state.tasks.filter((t) => t.status === 'todo' || t.status === 'carried');

  const byQuadrant = (q: Quadrant) => active.filter((t) => t.quadrant === q);
  const totalActive = active.length || 1;
  const q2Ratio = Math.round((byQuadrant('Q2').length / totalActive) * 100);

  const weekly = computeWeeklyReport({
    tasks: state.tasks,
    habits: state.habits,
    habitLogs: state.habitLogs,
    reviews: state.reviews,
    timeLogs: state.timeLogs,
  });

  return (
    <div className="space-y-5">
      {/* Header + Weekly Matrix Score Strip */}
      <div className="bento-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Matrix</h1>
              <InfoTip
                label="Matrix shortcuts"
                text="Drag tasks or tap Move. Shortcuts 1-4 change box."
              />
              <button
                type="button"
                onClick={() => setExplainerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--brand-accent-ink)] hover:border-[var(--brand-primary)] min-h-[44px]"
              >
                <HelpCircle size={14} aria-hidden="true" />
                Guide
              </button>
              <div className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold min-h-[44px] transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  <LayoutGrid size={13} aria-hidden="true" />
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold min-h-[44px] transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  <List size={13} aria-hidden="true" />
                  List
                </button>
              </div>
            </div>

            {!hintDismissed && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--ink-secondary)]">
                <span>Drag tasks or tap Move (keys 1–4)</span>
                <button
                  type="button"
                  onClick={dismissHint}
                  aria-label="Dismiss hint"
                  title="Dismiss"
                  className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <div className="w-full lg:w-80">
            <StatBar
              label="Schedule"
              valueText={`${q2Ratio}% (${byQuadrant('Q2').length})`}
              percentage={q2Ratio}
              helperText="Target: 40%+ in Schedule"
            />
          </div>
        </div>

        {/* Weekly Matrix Score Strip */}
        <div className="rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
          <span className="text-[var(--ink-primary)]">
            {weekly.quadrantPct.Q1}% Do Now · {weekly.quadrantPct.Q2}% Schedule · {weekly.quadrantPct.Q3}% Delegate ·{' '}
            {weekly.quadrantPct.Q4}% Eliminate
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)]">
            Target: Schedule
          </span>
        </div>
      </div>

      <QuadrantExplainerModal
        isOpen={explainerOpen}
        onClose={() => setExplainerOpen(false)}
        onAddToQuadrant={onOpenQuickAdd}
      />

      {/* Compact 2x2 Quadrant Map on narrow phones (< md) with tap-to-jump */}
      <div className="grid grid-cols-2 gap-2.5 md:hidden" aria-label="Compact 2 by 2 quadrant overview">
        {(
          [
            { q: 'Q1', bg: 'bg-[var(--q1-bg)] border-[var(--q1-border)] text-[var(--q1-ink)]' },
            { q: 'Q2', bg: 'bg-[var(--q2-bg)] border-[var(--q2-border)] text-[var(--q2-ink)]' },
            { q: 'Q3', bg: 'bg-[var(--q3-bg)] border-[var(--q3-border)] text-[var(--q3-ink)]' },
            { q: 'Q4', bg: 'bg-[var(--q4-bg)] border-[var(--q4-border)] text-[var(--q4-ink)]' },
          ] as const
        ).map((item) => {
          const count = byQuadrant(item.q).length;
          const meta = QUADRANT_META[item.q];
          return (
            <button
              key={item.q}
              type="button"
              onClick={() => {
                setViewMode('grid');
                setFocusedQuadrant(item.q);
                document
                  .getElementById(`quadrant-card-${item.q}`)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                window.setTimeout(() => setFocusedQuadrant(null), 1600);
              }}
              className={`min-h-[60px] p-3 rounded-[16px] border text-left flex items-center justify-between gap-2 transition-transform active:scale-[0.98] ${item.bg}`}
            >
              <div className="min-w-0">
                <p className="text-xs font-bold leading-tight truncate">{meta.label}</p>
                <p className="text-[11px] text-[var(--ink-muted)] leading-tight truncate mt-0.5">
                  {meta.code} · {meta.subtitle}
                </p>
              </div>
              <span className="text-base font-bold tabular-nums shrink-0">{count}</span>
            </button>
          );
        })}
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {(['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[]).map((q) => (
            <div key={q} id={`quadrant-card-${q}`} className="scroll-mt-24">
              <QuadrantCard
                quadrant={q}
                tasks={byQuadrant(q)}
                taskRepeats={state.taskRepeats}
                activeTimerTaskId={activeTimerTask?.id}
                highlighted={focusedQuadrant === q}
                onToggleDone={onToggleTaskDone}
                onMoveQuadrant={onMoveQuadrant}
                onDelete={onDeleteTask}
                onEditTask={onEditTask}
                onSkipToday={onSkipToday}
                onStartFocus={onStartFocus}
                onQuickAddInQuadrant={onOpenQuickAdd}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="bento-panel p-5 space-y-5">
          {(['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[]).map((q) => {
            const list = byQuadrant(q);
            const meta = QUADRANT_META[q];
            return (
              <div key={q} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                        {meta.label} ({list.length})
                      </h2>
                      {q === 'Q2' && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]">
                          Core
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      {meta.code} · {meta.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenQuickAdd(q)}
                    className="min-h-[44px] px-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline shrink-0"
                  >
                    + Add
                  </button>
                </div>
                {list.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] py-2 border-b border-[var(--border-hairline)]">
                    {meta.description}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {list.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        repeatRule={
                          task.repeatId
                            ? state.taskRepeats.find((r) => r.id === task.repeatId) ?? null
                            : null
                        }
                        activeTimerTaskId={activeTimerTask?.id}
                        onToggleDone={onToggleTaskDone}
                        onMoveQuadrant={onMoveQuadrant}
                        onDelete={onDeleteTask}
                        onEditTask={onEditTask}
                        onSkipToday={onSkipToday}
                        onStartFocus={onStartFocus}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
