import { useEffect, useState } from 'react';
import { HelpCircle, LayoutGrid, List } from 'lucide-react';
import { QuadrantCard } from '../components/QuadrantCard';
import { QuadrantExplainerModal } from '../components/QuadrantExplainerModal';
import { StatBar } from '../components/StatBar';
import { TaskCard } from '../components/TaskCard';
import { computeWeeklyReport, QUADRANT_META } from '../lib/rewindLogic';
import { Quadrant, RewindStoreState, Task } from '../types/rewind';

interface MatrixPageProps {
  state: RewindStoreState;
  searchQuery: string;
  activeTimerTask: Task | null;
  onToggleTaskDone: (taskId: string) => void;
  onMoveQuadrant: (taskId: string, quadrant: Quadrant) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocus: (task: Task) => void;
  onOpenQuickAdd: (quadrant: Quadrant) => void;
}

export function MatrixPage({
  state,
  searchQuery,
  activeTimerTask,
  onToggleTaskDone,
  onMoveQuadrant,
  onDeleteTask,
  onStartFocus,
  onOpenQuickAdd,
}: MatrixPageProps) {
  const [focusedQuadrant, setFocusedQuadrant] = useState<Quadrant | null>(null);
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<Quadrant>;
      setFocusedQuadrant(custom.detail);
      window.setTimeout(() => setFocusedQuadrant(null), 1600);
    };
    window.addEventListener('rewind:focus-quadrant', handler);
    return () => window.removeEventListener('rewind:focus-quadrant', handler);
  }, []);

  const query = searchQuery.trim().toLowerCase();
  const active = state.tasks.filter((t) => {
    if (t.status !== 'todo' && t.status !== 'carried') return false;
    if (query) {
      return t.title.toLowerCase().includes(query) || t.notes.toLowerCase().includes(query);
    }
    return true;
  });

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
              <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Eisenhower Matrix</h1>
              <button
                type="button"
                onClick={() => setExplainerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--brand-accent-ink)] hover:border-[var(--brand-primary)] min-h-[44px]"
              >
                <HelpCircle size={14} />
                How 4 quadrants work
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
                  <LayoutGrid size={13} />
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
                  <List size={13} />
                  List
                </button>
              </div>
            </div>
            <p className="text-sm text-[var(--ink-secondary)]">
              Drag tasks between quadrants or tap the move button on touch screens. Shortcuts: 1–4.
            </p>
          </div>

          <div className="w-full lg:w-80">
            <StatBar
              label="Q2 Planning Share"
              valueText={`${q2Ratio}% (${byQuadrant('Q2').length} tasks)`}
              percentage={q2Ratio}
              helperText="Aim for >= 40% of active tasks in Q2."
            />
          </div>
        </div>

        {/* Weekly Matrix Score Strip */}
        <div className="rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
          <span className="text-[var(--ink-primary)]">
            {weekly.quadrantPct.Q1}% Q1, {weekly.quadrantPct.Q2}% Q2, {weekly.quadrantPct.Q3}% Q3,{' '}
            {weekly.quadrantPct.Q4}% Q4.
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)]">
            Goal: raise Q2
          </span>
        </div>
      </div>

      <QuadrantExplainerModal
        isOpen={explainerOpen}
        onClose={() => setExplainerOpen(false)}
        onAddToQuadrant={onOpenQuickAdd}
      />

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {(['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[]).map((q) => (
            <QuadrantCard
              key={q}
              quadrant={q}
              tasks={byQuadrant(q)}
              activeTimerTaskId={activeTimerTask?.id}
              highlighted={focusedQuadrant === q}
              onToggleDone={onToggleTaskDone}
              onMoveQuadrant={onMoveQuadrant}
              onDelete={onDeleteTask}
              onStartFocus={onStartFocus}
              onQuickAddInQuadrant={onOpenQuickAdd}
            />
          ))}
        </div>
      ) : (
        <div className="bento-panel p-5 space-y-5">
          {(['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[]).map((q) => {
            const list = byQuadrant(q);
            const meta = QUADRANT_META[q];
            return (
              <div key={q} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                    {meta.code} · {meta.label} ({list.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => onOpenQuickAdd(q)}
                    className="min-h-[44px] px-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline"
                  >
                    + Add {q}
                  </button>
                </div>
                {list.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] py-2 border-b border-[var(--border-hairline)]">
                    No active tasks in {q}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {list.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        activeTimerTaskId={activeTimerTask?.id}
                        onToggleDone={onToggleTaskDone}
                        onMoveQuadrant={onMoveQuadrant}
                        onDelete={onDeleteTask}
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
