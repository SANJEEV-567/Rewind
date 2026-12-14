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
import { Award, Clock, Flame, Pencil, RefreshCw, Repeat, Sparkles, Target, TrendingUp } from 'lucide-react';
import { InfoTip } from '../components/InfoTip';
import { StatBar } from '../components/StatBar';
import { weeklyInsightAiApi } from '../lib/apiClient';
import { calculateForgivingStreak, computeWeeklyReport, QUADRANT_META } from '../lib/rewindLogic';
import { Quadrant, RewindStoreState, Task } from '../types/rewind';

interface WeekPageProps {
  state: RewindStoreState;
  onCacheWeeklyInsight: (weekStart: string, insightText: string) => void;
  onEditTask?: (task: Task) => void;
}

export function WeekPage({ state, onCacheWeeklyInsight, onEditTask }: WeekPageProps) {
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
    { code: 'Q1', label: 'Do Now', pct: report.quadrantPct.Q1, color: 'var(--q1-accent)' },
    { code: 'Q2', label: 'Schedule', pct: report.quadrantPct.Q2, color: 'var(--brand-primary)' },
    { code: 'Q3', label: 'Delegate', pct: report.quadrantPct.Q3, color: 'var(--q3-accent)' },
    { code: 'Q4', label: 'Eliminate', pct: report.quadrantPct.Q4, color: 'var(--q4-accent)' },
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
        err instanceof Error ? err.message : 'Offline. Try again later.'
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
    <div className="space-y-5">
      {/* Celebrate Wins First */}
      <section className="bento-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Week</h1>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5 tabular-nums">
              {report.weekStart}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-semibold tabular-nums">
            <Clock size={14} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
            {report.totalMinutesLogged}m focus
          </div>
        </div>

        {!hasAnyData ? (
          <div className="rounded-[18px] bg-[var(--bg-subtle)]/50 border border-dashed border-[var(--border-hairline)] p-5 text-center space-y-1.5">
            <p className="text-sm font-bold text-[var(--ink-primary)]">No data yet</p>
            <p className="text-xs text-[var(--ink-secondary)] max-w-md mx-auto">
              Complete a task or habit to start.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-[18px] bg-[var(--mint-bg)] border border-[var(--mint-border)] p-4 flex flex-wrap items-center gap-3">
              <Award size={18} className="text-[var(--mint-ink)] shrink-0" aria-hidden="true" />
              <p className="text-xs sm:text-sm font-semibold text-[var(--mint-ink)]">
                {completedTasks.length} done ({q2DoneCount} Schedule) · {report.totalMinutesLogged}m focus · Best: {report.bestDay.label}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="rounded-[20px] bg-[var(--mint-bg)] border border-[var(--mint-border)] text-[var(--mint-ink)] p-4 text-center">
                <p className="text-2xl font-bold tabular-nums">
                  {report.completionRate}%
                </p>
                <p className="text-xs font-medium opacity-85 mt-1">
                  Done
                </p>
              </div>
              <div className="rounded-[20px] bg-[var(--lavender-bg)] border border-[var(--lavender-border)] text-[var(--lavender-card-ink)] p-4 text-center">
                <p className="text-2xl font-bold tabular-nums">
                  {report.bestDay.label} · {report.bestDay.score}
                </p>
                <p className="text-xs font-medium opacity-90 mt-1">Best day</p>
              </div>
              <div className="rounded-[20px] bg-[var(--q3-bg)] border border-[var(--q3-border)] text-[var(--q3-ink)] p-4 text-center">
                <p className="text-2xl font-bold tabular-nums">
                  {report.worstDay.label} · {report.worstDay.score}
                </p>
                <p className="text-xs font-medium opacity-85 mt-1">
                  Quiet day
                </p>
              </div>
            </div>
          </>
        )}
      </section>

      {/* AI Weekly Insight Card */}
      <section className="bento-panel p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">AI insight</h2>
          </div>
          <button
            type="button"
            onClick={handleGenerateInsight}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
          >
            <RefreshCw size={14} className={aiLoading ? 'animate-spin' : ''} aria-hidden="true" />
            {aiLoading ? 'Loading...' : 'Get insight'}
          </button>
        </div>

        {state.cachedWeeklyInsight?.weekStart === report.weekStart ? (
          <p className="text-sm text-[var(--ink-primary)] leading-relaxed bg-[var(--bg-subtle)] p-4 rounded-[16px] border border-[var(--border-hairline)]">
            {state.cachedWeeklyInsight.insightText}
          </p>
        ) : (
          <p className="text-xs text-[var(--ink-secondary)]">
            Tap Get insight for weekly tips.
          </p>
        )}

        {aiError && <p className="text-xs text-red-600">{aiError}</p>}
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 min-w-0 bento-panel p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">Task mix</h2>
              <p className="text-xs font-semibold text-[var(--brand-accent-ink)] mt-0.5 tabular-nums">
                {report.quadrantPct.Q2}% Schedule
              </p>
            </div>
            <InfoTip
              label="Target share"
              text="Aim for 40%+ in Schedule to reduce urgent firefighting."
            />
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
                <Bar dataKey="q2" name="Schedule" stackId="a" fill="#7D6DF0" radius={[6, 6, 0, 0]} />
                <Bar dataKey="q1" name="Do Now" stackId="a" fill="#DC2626" />
                <Bar dataKey="q3" name="Delegate" stackId="a" fill="#F59E0B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Day score, Mood & Energy Trend */}
        <section className="lg:col-span-5 min-w-0 bento-panel p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TrendingUp size={18} className="text-[var(--brand-accent-ink)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  Day score
                </h2>
                <p className="text-xs font-semibold text-[var(--brand-accent-ink)] tabular-nums">
                  {report.bestDay.score} peak
                </p>
              </div>
            </div>
            <InfoTip
              label="Chart scale"
              text="Daily score (0–100) compared with mood and energy (scaled ×20)."
            />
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
                    borderRadius: '14px',
                    color: 'var(--ink-primary)',
                  }}
                />
                <Line type="monotone" dataKey="score" name="Day score" stroke="#7D6DF0" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="moodScaled" name="Mood" stroke="#22C55E" strokeWidth={2} connectNulls dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="energyScaled" name="Energy" stroke="#F59E0B" strokeWidth={2} connectNulls dot={{ r: 3.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Habit Streaks & Goals Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bento-panel p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <Flame size={17} className="text-amber-500" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">Habit streaks</h2>
          </div>
          {state.habits.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">No habits yet.</p>
          ) : (
            <div className="space-y-2">
              {state.habits.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between p-3.5 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs"
                >
                  <span className="font-semibold text-[var(--ink-primary)]">{h.name}</span>
                  <span className="font-bold text-[var(--q3-ink)] tabular-nums">
                    {calculateForgivingStreak(h, state.habitLogs)}d
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bento-panel p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <Target size={17} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">Goals</h2>
          </div>
          {state.goals.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">No goals yet.</p>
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

      {/* Week Tasks History (clickable to Edit) */}
      <section className="bento-panel p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Week tasks</h2>
          <span className="text-xs text-[var(--ink-muted)] tabular-nums">
            {state.tasks.filter((t) => t.status !== 'deleted').length}
          </span>
        </div>
        {state.tasks.filter((t) => t.status !== 'deleted').length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">No tasks yet.</p>
        ) : (
          <div className="space-y-2">
            {state.tasks
              .filter((t) => t.status !== 'deleted')
              .slice(0, 12)
              .map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onEditTask?.(task)}
                  aria-label={`Edit "${task.title}"`}
                  className="w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--brand-primary)]/50 min-h-[44px] text-xs transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] font-semibold shrink-0">
                      {QUADRANT_META[task.quadrant].label}
                    </span>
                    <span
                      className={`font-semibold truncate ${
                        task.status === 'done' || task.status === 'skipped'
                          ? 'line-through text-[var(--ink-muted)]'
                          : 'text-[var(--ink-primary)]'
                      }`}
                    >
                      {task.title}
                    </span>
                    {task.repeatId && (
                      <Repeat size={12} className="text-[var(--brand-accent-ink)] shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[var(--ink-muted)]">
                    <span className="capitalize">{task.status}</span>
                    <Pencil size={13} aria-hidden="true" />
                  </div>
                </button>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
