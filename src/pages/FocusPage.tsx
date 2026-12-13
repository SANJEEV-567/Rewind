import { InfoTip } from '../components/InfoTip';
import { PomodoroTimer } from '../components/PomodoroTimer';
import { PomodoroController } from '../hooks/usePomodoroController';
import { calculateLoggedMinutes, QUADRANT_META, toDateKey } from '../lib/rewindLogic';
import { Quadrant, RewindStoreState } from '../types/rewind';

interface FocusPageProps {
  state: RewindStoreState;
  timerController: PomodoroController;
}

export function FocusPage({ state, timerController }: FocusPageProps) {
  const activeTasks = state.tasks.filter((t) => t.status === 'todo' || t.status === 'carried');
  const isRunning = timerController.session.status === 'running';

  const todayKey = toDateKey(new Date());
  const todayLogs = state.timeLogs.filter((l) => toDateKey(new Date(l.startedAt)) === todayKey);
  const todayTotal = calculateLoggedMinutes(todayLogs);

  const byQuadrant: Record<Quadrant, number> = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
  const byTask = new Map<string, { title: string; quadrant: Quadrant; minutes: number }>();

  for (const log of todayLogs) {
    const mins = calculateLoggedMinutes([log]);
    const task = state.tasks.find((t) => t.id === log.taskId);
    const q: Quadrant = task?.quadrant ?? 'Q2';
    byQuadrant[q] += mins;
    if (task) {
      const prev = byTask.get(task.id);
      byTask.set(task.id, {
        title: task.title,
        quadrant: q,
        minutes: (prev?.minutes ?? 0) + mins,
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="max-w-2xl mx-auto space-y-3">
        <PomodoroTimer
          variant="full"
          controller={timerController}
          todayMinutesLogged={todayTotal}
          activeTasks={activeTasks}
        />
        <div className="flex items-center justify-center gap-1 text-[11px] text-[var(--ink-muted)]">
          <span>Tracks time inside Rewind</span>
          <InfoTip
            label="Timer limit"
            text="A web app cannot track or block other apps or tabs on your device."
          />
        </div>
      </div>

      {/* Hide extra summary while running so single-task view stays distraction-free */}
      {!isRunning && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bento-panel p-5 sm:p-6 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--ink-primary)]">By box</h2>
              <span className="text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                {todayTotal}m
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[]).map((q) => (
                <div
                  key={q}
                  className="p-3.5 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-[var(--ink-secondary)]">
                    {QUADRANT_META[q].label}
                  </span>
                  <span className="font-bold tabular-nums text-[var(--ink-primary)]">
                    {byQuadrant[q]}m
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bento-panel p-5 sm:p-6 space-y-3.5">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">By task</h2>
            {byTask.size === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-4 text-center rounded-[16px] border border-dashed border-[var(--border-hairline)]">
                No focus logged yet.
              </p>
            ) : (
              <div className="space-y-2">
                {Array.from(byTask.values()).map((item) => (
                  <div
                    key={item.title}
                    className="p-3.5 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-semibold text-[var(--ink-primary)] truncate">
                      {item.title}
                    </span>
                    <span className="font-bold tabular-nums shrink-0">{item.minutes}m</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
