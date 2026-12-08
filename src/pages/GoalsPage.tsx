import { useState } from 'react';
import { Plus, Target, Trash2 } from 'lucide-react';
import { StatBar } from '../components/StatBar';
import { GoalCategory, RewindStoreState } from '../types/rewind';

interface GoalsPageProps {
  state: RewindStoreState;
  onCreateGoal: (title: string, category: GoalCategory, weeklyTargetHours: number) => void;
  onDeleteGoal: (goalId: string) => void;
  onCreateLinkedQ2Task: (goalId: string, title: string) => void;
}

export function GoalsPage({
  state,
  onCreateGoal,
  onDeleteGoal,
  onCreateLinkedQ2Task,
}: GoalsPageProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GoalCategory>('skills');
  const [weeklyTargetHours, setWeeklyTargetHours] = useState(3);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onCreateGoal(trimmed, category, weeklyTargetHours);
    setTitle('');
    setWeeklyTargetHours(3);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="lg:col-span-7 bento-panel p-5 sm:p-6 space-y-5">
        <div>
          <div className="flex items-center gap-2">
            <Target size={20} className="text-[var(--brand-accent-ink)]" />
            <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Non-Academic Goals</h1>
          </div>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Protect skills, side projects, fitness, and hobbies by linking them to Q2 tasks so exams
            never push them out.
          </p>
        </div>

        {state.goals.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 rounded-[18px]">
            <p className="text-sm font-bold text-[var(--ink-primary)]">No personal goals yet</p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Add one skill, project, fitness, or hobby goal on the right.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {state.goals.map((goal) => {
              const linked = state.tasks.filter(
                (t) => t.goalId === goal.id && t.status !== 'deleted'
              );
              const doneMins = linked
                .filter((t) => t.status === 'done')
                .reduce((sum, t) => sum + t.estimateMin, 0);
              const targetMins = Math.max(30, goal.weeklyTargetHours * 60);
              const pct = Math.min(100, Math.round((doneMins / targetMins) * 100));

              return (
                <div
                  key={goal.id}
                  className="p-4 rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex px-2.5 py-0.5 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] text-[11px] font-bold uppercase tracking-wide">
                        {goal.category}
                      </span>
                      <h2 className="text-base font-bold text-[var(--ink-primary)] mt-1">{goal.title}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      aria-label={`Delete goal ${goal.title}`}
                      className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--ink-muted)] hover:text-red-600 shrink-0"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <StatBar
                    label="Weekly Q2 Progress"
                    valueText={`${(doneMins / 60).toFixed(1)}h / ${goal.weeklyTargetHours}h`}
                    percentage={pct}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                      {linked.length} linked task{linked.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCreateLinkedQ2Task(goal.id, `Q2 block: ${goal.title}`)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] text-xs font-semibold min-h-[44px]"
                    >
                      <Plus size={13} />
                      Add 30m Q2 Task
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <aside className="lg:col-span-5">
        <form
          onSubmit={handleAdd}
          className="bento-panel p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Add Personal Goal</h2>
          <div>
            <label htmlFor="goal-title" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
              Goal Title
            </label>
            <input
              id="goal-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Ship portfolio API or Run 10km/week"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="goal-cat" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Category
              </label>
              <select
                id="goal-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as GoalCategory)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base"
              >
                <option value="skills">Skills</option>
                <option value="projects">Projects</option>
                <option value="fitness">Fitness</option>
                <option value="hobbies">Hobbies</option>
              </select>
            </div>
            <div>
              <label htmlFor="goal-hours" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Weekly Target (hours)
              </label>
              <input
                id="goal-hours"
                type="number"
                step="0.5"
                min="0.5"
                max="40"
                value={weeklyTargetHours}
                onChange={(e) => setWeeklyTargetHours(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <Plus size={16} />
            Create Goal
          </button>
        </form>
      </aside>
    </div>
  );
}
