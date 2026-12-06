import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Pause, Play, RotateCcw, Smartphone, Timer } from 'lucide-react';
import { calculateLoggedMinutes, QUADRANT_META, toDateKey } from '../lib/rewindLogic';
import { Quadrant, RewindStoreState, Task } from '../types/rewind';

interface FocusPageProps {
  state: RewindStoreState;
  activeTimerTask: Task | null;
  onSelectTask: (task: Task | null) => void;
  onLogFocusSession: (
    taskId: string,
    startedAt: string,
    endedAt: string,
    distractedCount: number
  ) => void;
}

export function FocusPage({
  state,
  activeTimerTask,
  onSelectTask,
  onLogFocusSession,
}: FocusPageProps) {
  const activeTasks = state.tasks.filter((t) => t.status === 'todo' || t.status === 'carried');
  const selectedTask = activeTimerTask ?? activeTasks[0] ?? null;

  const [durationMin, setDurationMin] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [distractedCount, setDistractedCount] = useState(0);
  const [sessionStartIso, setSessionStartIso] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const onLogRef = useRef(onLogFocusSession);
  onLogRef.current = onLogFocusSession;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!running || secondsLeft > 0) return;
    setRunning(false);
    if (selectedTask && sessionStartIso) {
      onLogRef.current(selectedTask.id, sessionStartIso, new Date().toISOString(), distractedCount);
      setStatusMessage(`Logged ${durationMin}m focus session (${distractedCount} distractions).`);
    }
    setDistractedCount(0);
    setSessionStartIso(null);
  }, [running, secondsLeft, selectedTask, sessionStartIso, durationMin, distractedCount]);

  const selectPreset = (mins: number) => {
    setRunning(false);
    setSessionStartIso(null);
    setDistractedCount(0);
    setDurationMin(mins);
    setSecondsLeft(mins * 60);
    setStatusMessage('');
  };

  const toggleRun = () => {
    if (!running && !sessionStartIso) {
      setSessionStartIso(new Date().toISOString());
    }
    setStatusMessage('');
    setRunning((prev) => !prev);
  };

  const finishAndLog = () => {
    const elapsedSeconds = durationMin * 60 - secondsLeft;
    if (selectedTask && (elapsedSeconds >= 1 || sessionStartIso)) {
      const effectiveSeconds = Math.max(60, elapsedSeconds);
      const ended = new Date();
      const started = new Date(ended.getTime() - effectiveSeconds * 1000);
      const minsLogged = Math.max(1, Math.round(effectiveSeconds / 60));
      onLogFocusSession(selectedTask.id, started.toISOString(), ended.toISOString(), distractedCount);
      setStatusMessage(`Logged ${minsLogged}m to "${selectedTask.title}".`);
    }
    setRunning(false);
    setSessionStartIso(null);
    setDistractedCount(0);
    setSecondsLeft(durationMin * 60);
  };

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

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      {/* Single-Task Focus Mode */}
      <section className="max-w-2xl mx-auto bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 sm:p-8 space-y-6 text-center">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--brand-primary)]">
            <Timer size={15} />
            Single-Task Focus Mode
          </span>
          <div className="flex items-center gap-1">
            {[15, 25, 45].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => selectPreset(m)}
                className={`min-w-[44px] min-h-[38px] px-3 rounded-lg text-xs font-semibold tabular-nums ${
                  durationMin === m
                    ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        {!running && (
          <div className="text-left">
            <label htmlFor="focus-task-select" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
              One active task at a time
            </label>
            <select
              id="focus-task-select"
              value={selectedTask?.id ?? ''}
              onChange={(e) => {
                const found = activeTasks.find((t) => t.id === e.target.value) ?? null;
                onSelectTask(found);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm text-[var(--ink-primary)]"
            >
              {activeTasks.length === 0 && <option value="">No active tasks</option>}
              {activeTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.quadrant}] {t.title} ({t.estimateMin}m est)
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="py-4 space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--ink-primary)]">
            {selectedTask ? selectedTask.title : 'Add a task to start focusing'}
          </h1>
          <p className="text-5xl sm:text-6xl font-bold font-mono-tabular text-[var(--ink-primary)] py-2">
            {mins}:{secs}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={!selectedTask}
            onClick={toggleRun}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 text-white text-sm font-semibold min-h-[48px]"
          >
            {running ? <Pause size={18} /> : <Play size={18} />}
            {running ? 'Pause' : 'Start Focus'}
          </button>

          <button
            type="button"
            onClick={() => selectPreset(durationMin)}
            className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold min-h-[48px]"
          >
            <RotateCcw size={15} />
            Reset
          </button>

          {selectedTask && (
            <button
              type="button"
              onClick={finishAndLog}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--success-bg)] text-[var(--success-ink)] text-xs font-semibold min-h-[48px]"
            >
              <CheckCircle2 size={15} />
              Complete &amp; Log
            </button>
          )}
        </div>

        {/* One-tap "I got distracted" counter */}
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setDistractedCount((c) => c + 1)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--q3-border)] bg-[var(--q3-bg)] text-[var(--q3-ink)] text-xs font-semibold min-h-[44px]"
          >
            <Smartphone size={14} />
            I got distracted ({distractedCount})
          </button>
        </div>

        {statusMessage && (
          <p className="text-xs font-semibold text-[var(--success-ink)]">{statusMessage}</p>
        )}

        <p className="inline-flex items-center justify-center gap-1.5 text-[11px] text-[var(--ink-muted)] pt-2">
          <AlertCircle size={13} />
          Honest note: a web app cannot track or block other apps or tabs on your device.
        </p>
      </section>

      {/* Hide extra summary while running so single-task view stays distraction-free */}
      {!running && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-3">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Today&apos;s Time by Quadrant ({todayTotal}m total)
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {(['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[]).map((q) => (
                <div
                  key={q}
                  className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-[var(--ink-secondary)]">
                    {q} · {QUADRANT_META[q].label}
                  </span>
                  <span className="font-bold tabular-nums text-[var(--ink-primary)]">
                    {byQuadrant[q]}m
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-3">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">Today&apos;s Time by Task</h2>
            {byTask.size === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">No focus sessions logged today yet.</p>
            ) : (
              <div className="space-y-2">
                {Array.from(byTask.values()).map((item) => (
                  <div
                    key={item.title}
                    className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-semibold text-[var(--ink-primary)] truncate">
                      [{item.quadrant}] {item.title}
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
