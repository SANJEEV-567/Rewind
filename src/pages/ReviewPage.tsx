import { ArrowRight, BatteryCharging, Calendar, RotateCcw, Smile } from 'lucide-react';
import { ReviewForm } from '../components/ReviewForm';
import { toDateKey } from '../lib/rewindLogic';
import { RewindStoreState, RoutePath } from '../types/rewind';

interface ReviewPageProps {
  state: RewindStoreState;
  onSaveReview: (payload: {
    date: string;
    mood: number;
    energy: number;
    wentWell: string;
    didnt: string;
    fix: string;
    q2WatchTaskId: string | null;
  }) => void;
  onNavigate: (route: RoutePath) => void;
}

export function ReviewPage({ state, onSaveReview, onNavigate }: ReviewPageProps) {
  const todayKey = toDateKey(new Date());
  const existingToday = state.reviews.find((r) => r.date === todayKey);
  const pastReviews = [...state.reviews].sort((a, b) => b.date.localeCompare(a.date));

  const q2Active = state.tasks.filter(
    (t) => t.quadrant === 'Q2' && (t.status === 'todo' || t.status === 'carried')
  );
  const carryOverList = state.tasks.filter(
    (t) => t.status === 'carried' || (t.status === 'todo' && t.dueAt && new Date(t.dueAt) < new Date())
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7">
        <ReviewForm
          key={`${todayKey}-${existingToday?.id ?? 'new'}`}
          dateKey={todayKey}
          existingReview={existingToday}
          q2Tasks={q2Active}
          onSubmit={onSaveReview}
        />
      </div>

      <aside className="lg:col-span-5 space-y-6">
        {/* Carry-Over List + One-Tap Plan Tomorrow */}
        <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Fresh-Start Carry-Over ({carryOverList.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/plan')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold min-h-[44px] shrink-0"
            >
              Plan tomorrow
              <ArrowRight size={13} />
            </button>
          </div>
          {carryOverList.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              Nothing overdue right now. Unfinished tasks roll forward gently at midnight in{' '}
              {state.profile.timezone}.
            </p>
          ) : (
            <ul className="space-y-2">
              {carryOverList.map((task) => (
                <li
                  key={task.id}
                  className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[var(--ink-primary)] truncate">
                    {task.title}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-semibold shrink-0">
                    <RotateCcw size={11} />
                    Fresh start
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Night Reviews */}
        <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">Recent Night Reviews</h2>
            <span className="text-xs text-[var(--ink-muted)] tabular-nums">
              {pastReviews.length} entries
            </span>
          </div>

          {pastReviews.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)] py-6 text-center border border-dashed border-[var(--border-hairline)] rounded-xl">
              Your saved nightly reflections will appear here.
            </p>
          ) : (
            <div className="space-y-3">
              {pastReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)] tabular-nums">
                      <Calendar size={13} />
                      {rev.date}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand-primary)]">
                        <Smile size={13} />
                        Mood {rev.mood}/5
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-secondary)]">
                        <BatteryCharging size={13} />
                        Energy {rev.energy ?? 3}/5
                      </span>
                    </div>
                  </div>
                  {rev.wentWell && (
                    <p className="text-xs text-[var(--ink-primary)]">
                      <span className="font-semibold text-[var(--success-ink)]">Win:</span>{' '}
                      {rev.wentWell}
                    </p>
                  )}
                  {rev.didnt && (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      <span className="font-semibold">Blocker:</span> {rev.didnt}
                    </p>
                  )}
                  {rev.fix && (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      <span className="font-semibold text-[var(--brand-primary)]">Tomorrow:</span>{' '}
                      {rev.fix}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
