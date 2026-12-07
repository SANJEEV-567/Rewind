import { ArrowRight, BookOpen, Compass, Flame, Moon, Target } from 'lucide-react';
import { calculateForgivingStreak, calculateLoggedMinutes, computeRealInsights } from '../lib/rewindLogic';
import { RewindStoreState, RoutePath } from '../types/rewind';

interface InsightsPageProps {
  state: RewindStoreState;
  onNavigate: (route: RoutePath) => void;
}

export function InsightsPage({ state, onNavigate }: InsightsPageProps) {
  const insights = computeRealInsights({
    tasks: state.tasks,
    sleepLogs: state.sleepLogs,
    timeLogs: state.timeLogs,
    reviews: state.reviews,
    goals: state.goals,
  });

  const avgSleepHours =
    state.sleepLogs.length > 0
      ? (state.sleepLogs.reduce((sum, s) => sum + s.hours, 0) / state.sleepLogs.length).toFixed(1)
      : null;
  const bestStreak = state.habits.reduce(
    (max, h) => Math.max(max, calculateForgivingStreak(h, state.habitLogs)),
    0
  );
  const studyDone = state.tasks.filter((t) => t.status === 'done').length;
  const focusMins = calculateLoggedMinutes(state.timeLogs);

  return (
    <div className="space-y-6">
      <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-2">
        <div className="flex items-center gap-2">
          <Compass size={20} className="text-[var(--brand-primary)]" />
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Life Balance &amp; Insights</h1>
        </div>
        <p className="text-sm text-[var(--ink-secondary)]">
          Computed strictly from your real logs — sleep, health, study, and personal goals side by side.
        </p>
      </section>

      {/* Side-by-side Life Balance Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)]">
            <span>Sleep</span>
            <Moon size={15} className="text-[var(--brand-primary)]" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
            {avgSleepHours ? `${avgSleepHours}h avg` : 'No logs'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/habits')}
            className="min-h-[44px] text-xs font-semibold text-[var(--brand-primary)] hover:underline inline-flex items-center gap-1"
          >
            Log sleep <ArrowRight size={12} />
          </button>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)]">
            <span>Health &amp; Habits</span>
            <Flame size={15} className="text-amber-500" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
            {bestStreak}d top streak
          </p>
          <p className="text-xs text-[var(--ink-muted)]">{state.habits.length} habits active</p>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)]">
            <span>Study &amp; Work</span>
            <BookOpen size={15} className="text-[var(--success-ink)]" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
            {studyDone} done · {focusMins}m
          </p>
          <p className="text-xs text-[var(--ink-muted)]">Total tasks &amp; focus logged</p>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-muted)]">
            <span>Personal Goals</span>
            <Target size={15} className="text-[var(--brand-primary)]" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
            {state.goals.length} active
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/goals')}
            className="min-h-[44px] text-xs font-semibold text-[var(--brand-primary)] hover:underline inline-flex items-center gap-1"
          >
            Manage goals <ArrowRight size={12} />
          </button>
        </div>
      </div>

      {/* Real-Data Pattern Cards (never invented) */}
      <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--ink-primary)]">Real-Data Pattern Cards</h2>
        {!insights.enoughData ? (
          <div className="rounded-xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-hairline)] p-6 text-center space-y-2">
            <p className="text-sm font-bold text-[var(--ink-primary)]">
              Not enough data yet ({insights.daysTracked}/{insights.requiredDays} days tracked)
            </p>
            <p className="text-xs text-[var(--ink-secondary)] max-w-md mx-auto">
              REWIND never invents fake patterns. Keep logging sleep, tasks, and night reviews for{' '}
              {Math.max(1, insights.requiredDays - insights.daysTracked)} more day(s) to unlock
              personalized correlations.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {insights.cards.map((card) => (
              <div
                key={card.id}
                className={`p-4 rounded-xl border space-y-1.5 ${
                  card.tone === 'caution'
                    ? 'bg-[var(--q3-bg)] border-[var(--q3-border)]'
                    : 'bg-[var(--q2-bg)] border-[var(--q2-border)]'
                }`}
              >
                <h3 className="text-sm font-bold text-[var(--ink-primary)]">{card.title}</h3>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{card.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
