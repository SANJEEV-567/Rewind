import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { Task } from '../types/rewind';

interface PomodoroTimerProps {
  linkedTask: Task | null;
  todayMinutesLogged: number;
  onLogFocusSession: (taskId: string, startedAt: string, endedAt: string) => void;
  onClearTask?: () => void;
}

export function PomodoroTimer({
  linkedTask,
  todayMinutesLogged,
  onLogFocusSession,
  onClearTask,
}: PomodoroTimerProps) {
  const [durationMin, setDurationMin] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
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
    if (linkedTask && sessionStartIso) {
      onLogRef.current(linkedTask.id, sessionStartIso, new Date().toISOString());
      setStatusMessage(`Logged ${durationMin}m focus session.`);
    }
    setSessionStartIso(null);
  }, [running, secondsLeft, linkedTask, sessionStartIso, durationMin]);

  const selectPreset = (mins: number) => {
    setRunning(false);
    setSessionStartIso(null);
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
    if (linkedTask && (elapsedSeconds >= 1 || sessionStartIso)) {
      const effectiveSeconds = Math.max(60, elapsedSeconds);
      const ended = new Date();
      const started = new Date(ended.getTime() - effectiveSeconds * 1000);
      const minsLogged = Math.max(1, Math.round(effectiveSeconds / 60));
      onLogFocusSession(linkedTask.id, started.toISOString(), ended.toISOString());
      setStatusMessage(`Logged ${minsLogged}m to "${linkedTask.title}".`);
    } else {
      setStatusMessage('Select Play on a task and start the timer first.');
    }
    setRunning(false);
    setSessionStartIso(null);
    setSecondsLeft(durationMin * 60);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Timer size={18} className="text-[var(--brand-primary)]" />
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">Focus Pomodoro</h3>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
            Today&apos;s focus total: {todayMinutesLogged}m
          </p>
        </div>

        <div className="flex items-center gap-1">
          {[15, 25, 45].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => selectPreset(m)}
              className={`min-w-[40px] min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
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

      <div className="flex items-center justify-between gap-4 bg-[var(--bg-subtle)] rounded-xl p-4 border border-[var(--border-hairline)]">
        <div className="min-w-0">
          <p className="text-3xl font-bold font-mono-tabular text-[var(--ink-primary)]">
            {mins}:{secs}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] truncate mt-1">
            {linkedTask ? `Linked: ${linkedTask.title}` : 'Select Play on any task to link timer'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleRun}
            aria-label={running ? 'Pause focus timer' : 'Start focus timer'}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white flex items-center justify-center transition-colors"
          >
            {running ? <Pause size={18} /> : <Play size={18} />}
          </button>

          <button
            type="button"
            onClick={() => selectPreset(durationMin)}
            aria-label="Reset focus timer"
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center"
          >
            <RotateCcw size={15} />
          </button>

          {linkedTask && (
            <button
              type="button"
              onClick={finishAndLog}
              aria-label="Stop and log focus session"
              title="Stop & log elapsed minutes to task"
              className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--success-ink)] hover:bg-[var(--success-bg)] flex items-center justify-center"
            >
              <CheckCircle2 size={16} />
            </button>
          )}
        </div>
      </div>

      {(statusMessage || linkedTask) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--ink-muted)]">{statusMessage || 'Timer logs directly to today & weekly report.'}</span>
          {linkedTask && onClearTask && (
            <button
              type="button"
              onClick={onClearTask}
              className="text-[var(--brand-primary)] font-medium hover:underline shrink-0"
            >
              Unlink
            </button>
          )}
        </div>
      )}
    </div>
  );
}
