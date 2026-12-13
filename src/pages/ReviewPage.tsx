import { ArrowRight, BatteryCharging, Calendar, RotateCcw, Smile } from 'lucide-react';
import { InfoTip } from '../components/InfoTip';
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
          key={todayKey}
          dateKey={todayKey}
          existingReview={existingToday}
          q2Tasks={q2Active}
          onSubmit={onSaveReview}
        />
      </div>

      <aside className="lg:col-span-5 space-y-5">
        {/* Carry-Over List + One-Tap Plan Tomorrow */}
        <section className="bento-panel p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Moved tomorrow ({carryOverList.length})
              </h2>
              <InfoTip
                label="Carry-over schedule"
                text={`Unfinished tasks move forward gently at midnight (${state.profile.timezone}).`}
              />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/plan')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px] shrink-0"
            >
              Plan
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
          {carryOverList.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              Nothing carried over.
            </p>
          ) : (
            <ul className="space-y-2">
              {carryOverList.map((task) => (
                <li
                  key={task.id}
                  className="p-3.5 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[var(--ink-primary)] truncate">
                    {task.title}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--pill-progress-bg)] text-[var(--pill-progress-ink)] font-semibold shrink-0">
                    <RotateCcw size={11} aria-hidden="true" />
                    Moved tomorrow
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Night Reviews */}
        <section className="bento-panel p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">Past reviews</h2>
            <span className="text-xs text-[var(--ink-muted)] tabular-nums">
              {pastReviews.length}
            </span>
          </div>

          {pastReviews.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)] py-6 text-center border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 rounded-[18px]">
              Saved reviews appear here.
            </p>
          ) : (
            <div className="space-y-3">
              {pastReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="p-4 rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)] tabular-nums">
                      <Calendar size={13} />
                      {rev.date}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand-accent-ink)]">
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
                      <span className="font-semibold">Hard:</span> {rev.didnt}
                    </p>
                  )}
                  {rev.fix && (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      <span className="font-semibold text-[var(--brand-accent-ink)]">Fix:</span>{' '}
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
