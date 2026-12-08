import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Clock, Flame, RefreshCw, Sparkles, Target, TrendingUp } from 'lucide-react';
import { StatBar } from '../components/StatBar';
import { weeklyInsightAiApi } from '../lib/apiClient';
import { calculateForgivingStreak, computeWeeklyReport } from '../lib/rewindLogic';
import { Quadrant, RewindStoreState } from '../types/rewind';

interface WeekPageProps {
  state: RewindStoreState;
  onCacheWeeklyInsight: (weekStart: string, insightText: string) => void;
}

export function WeekPage({ state, onCacheWeeklyInsight }: WeekPageProps) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const report = computeWeeklyReport({
    tasks: state.tasks,
    habits: state.habits,
    habitLogs: state.habitLogs,
    reviews: state.reviews,
    timeLogs: state.timeLogs,
  });

  const completedTasks = state.tasks.filter((t) => t.status === 'done');
  const q2DoneCount = completedTasks.filter((t) => t.quadrant === 'Q2').length;

  const quadrantBars: { code: Quadrant; label: string; pct: number; color: string }[] = [
    { code: 'Q1', label: 'Q1 · Do now', pct: report.quadrantPct.Q1, color: 'var(--q1-accent)' },
    { code: 'Q2', label: 'Q2 · Schedule', pct: report.quadrantPct.Q2, color: 'var(--brand-primary)' },
    { code: 'Q3', label: 'Q3 · Delegate', pct: report.quadrantPct.Q3, color: 'var(--q3-accent)' },
    { code: 'Q4', label: 'Q4 · Delete', pct: report.quadrantPct.Q4, color: 'var(--q4-accent)' },
  ];

  const handleGenerateInsight = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const data = await weeklyInsightAiApi({
        weekStart: report.weekStart,
        quadrantPct: report.quadrantPct,
        completionRate: report.completionRate,
        bestDay: report.bestDay.label,
        worstDay: report.worstDay.label,
        totalMinutesLogged: report.totalMinutesLogged,
      });
      onCacheWeeklyInsight(report.weekStart, data.insightText);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to reach server AI route while offline.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const hasAnyData =
    state.tasks.length > 0 ||
    state.habits.length > 0 ||
    state.reviews.length > 0 ||
    state.timeLogs.length > 0;

  return (
    <div className="space-y-6">
      {/* Celebrate Wins First */}
      <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Weekly Report</h1>
            <p className="text-sm text-[var(--ink-secondary)] mt-1 tabular-nums">
              Week starting {report.weekStart} · Wins first, then where to shift toward Q2
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-semibold tabular-nums">
            <Clock size={14} className="text-[var(--brand-primary)]" />
            {report.totalMinutesLogged} focus minutes logged
          </div>
        </div>

        {!hasAnyData ? (
          <div className="rounded-xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-hairline)] p-5 text-center space-y-1.5">
            <p className="text-sm font-bold text-[var(--ink-primary)]">Not enough data yet</p>
            <p className="text-xs text-[var(--ink-secondary)] max-w-md mx-auto">
              Complete a task, log a focus session, track a habit, or finish a Night Review to see your real weekly summary.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-xl bg-[var(--success-bg)] border border-emerald-300/60 dark:border-emerald-800/60 p-4 flex flex-wrap items-center gap-3">
              <Award size={18} className="text-[var(--success-ink)] shrink-0" />
              <p className="text-xs sm:text-sm font-medium text-[var(--success-ink)]">
                Wins this week: {completedTasks.length} completed task{completedTasks.length === 1 ? '' : 's'} (
                {q2DoneCount} in Q2) and {report.totalMinutesLogged} focused minutes logged. Best day:{' '}
                {report.bestDay.label} ({report.bestDay.score}/100).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl bg-[var(--success-bg)] p-4 text-center">
                <p className="text-2xl font-bold text-[var(--success-ink)] tabular-nums">
                  {report.completionRate}%
                </p>
                <p className="text-xs font-medium text-[var(--ink-secondary)] mt-1">
                  Task Completion Rate
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--q2-bg)] p-4 text-center">
                <p className="text-2xl font-bold text-[var(--q2-ink)] tabular-nums">
                  {report.bestDay.label} ({report.bestDay.score})
                </p>
                <p className="text-xs font-medium text-[var(--ink-secondary)] mt-1">Best Day Score</p>
              </div>
              <div className="rounded-2xl bg-[var(--q3-bg)] p-4 text-center">
                <p className="text-2xl font-bold text-[var(--q3-ink)] tabular-nums">
                  {report.worstDay.label} ({report.worstDay.score})
                </p>
                <p className="text-xs font-medium text-[var(--ink-secondary)] mt-1">
                  Hardest Day (Room to Protect Q2)
                </p>
              </div>
            </div>
          </>
        )}
      </section>

      {/* AI Weekly Insight Card */}
      <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-[var(--brand-primary)]" />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">Weekly Coaching Insight</h2>
          </div>
          <button
            type="button"
            onClick={handleGenerateInsight}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold min-h-[44px]"
          >
            <RefreshCw size={14} className={aiLoading ? 'animate-spin' : ''} />
            {aiLoading ? 'Analyzing week...' : 'Generate AI Insight'}
          </button>
        </div>

        {state.cachedWeeklyInsight?.weekStart === report.weekStart ? (
          <p className="text-sm text-[var(--ink-primary)] leading-relaxed bg-[var(--bg-subtle)] p-4 rounded-xl border border-[var(--border-hairline)]">
            {state.cachedWeeklyInsight.insightText}
          </p>
        ) : (
          <p className="text-sm text-[var(--ink-secondary)]">
            Click &ldquo;Generate AI Insight&rdquo; for 2–3 supportive sentences with practical Q2
            suggestions grounded in this week&apos;s numbers.
          </p>
        )}

        {aiError && <p className="text-xs text-red-600">{aiError}</p>}
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 min-w-0 bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-4 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Quadrant Distribution &amp; Output
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Goal: raise Q2 scheduled work above 40% so fewer deadlines turn into Q1 crises.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {quadrantBars.map((item) => (
              <StatBar
                key={item.code}
                label={item.label}
                valueText={`${item.pct}%`}
                percentage={item.pct}
                accentColor={item.color}
              />
            ))}
          </div>

          <div className="h-56 sm:h-64 w-full min-w-0 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.dailySeries} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                <XAxis
                  dataKey="day"
                  interval="preserveStartEnd"
                  tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  width={32}
                  tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: '12px',
                    color: 'var(--ink-primary)',
                  }}
                />
                <Bar dataKey="q2" name="Q2 Schedule" stackId="a" fill="#3347D9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="q1" name="Q1 Do now" stackId="a" fill="#DC2626" />
                <Bar dataKey="q3" name="Q3 Delegate" stackId="a" fill="#D97706" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Daily Score, Mood & Energy Trend */}
        <section className="lg:col-span-5 min-w-0 bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp size={18} className="text-[var(--brand-primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Score, Mood &amp; Energy Trend
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Daily score (0–100) vs nightly mood and energy (scaled ×20).
              </p>
            </div>
          </div>

          <div className="h-60 sm:h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                data={report.dailySeries.map((d) => ({
                  ...d,
                  moodScaled: d.mood !== null ? d.mood * 20 : null,
                  energyScaled: d.energy !== null ? d.energy * 20 : null,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                <XAxis
                  dataKey="day"
                  interval="preserveStartEnd"
                  tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
                />
                <YAxis
                  domain={[0, 100]}
                  width={36}
                  tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: '12px',
                    color: 'var(--ink-primary)',
                  }}
                />
                <Line type="monotone" dataKey="score" name="Daily Score" stroke="#3347D9" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="moodScaled" name="Mood (x20)" stroke="#16A34A" strokeWidth={2} connectNulls dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="energyScaled" name="Energy (x20)" stroke="#D97706" strokeWidth={2} connectNulls dot={{ r: 3.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Habit Streaks & Goals Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <Flame size={17} className="text-amber-500" />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">Forgiving Habit Streaks</h2>
          </div>
          {state.habits.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">No habits tracked yet.</p>
          ) : (
            <div className="space-y-2">
              {state.habits.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs"
                >
                  <span className="font-semibold text-[var(--ink-primary)]">{h.name}</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                    {calculateForgivingStreak(h, state.habitLogs)}d streak
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <Target size={17} className="text-[var(--brand-primary)]" />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">Goals Progress</h2>
          </div>
          {state.goals.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">No goals added yet.</p>
          ) : (
            <div className="space-y-3">
              {state.goals.map((goal) => {
                const linkedDoneMins = state.tasks
                  .filter((t) => t.goalId === goal.id && t.status === 'done')
                  .reduce((sum, t) => sum + t.estimateMin, 0);
                const targetMins = Math.max(30, goal.weeklyTargetHours * 60);
                const pct = Math.min(100, Math.round((linkedDoneMins / targetMins) * 100));
                return (
                  <StatBar
                    key={goal.id}
                    label={`${goal.title} (${goal.category})`}
                    valueText={`${(linkedDoneMins / 60).toFixed(1)}h / ${goal.weeklyTargetHours}h`}
                    percentage={pct}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
