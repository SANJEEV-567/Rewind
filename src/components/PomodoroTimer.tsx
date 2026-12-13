import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  SkipForward,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PomodoroController } from '../hooks/usePomodoroController';
import { requestTimerNotificationPermission } from '../lib/timerAlerts';
import {
  POMODORO_LIMITS,
  POMODORO_PRESETS,
  stepPhaseMinutes,
  TimerPhase,
  TimerPresetId,
} from '../lib/timerEngine';
import { Task } from '../types/rewind';
import { InfoTip } from './InfoTip';

interface PomodoroTimerProps {
  variant?: 'compact' | 'full';
  controller: PomodoroController;
  todayMinutesLogged: number;
  activeTasks?: Task[];
  onClearTask?: () => void;
}

interface DurationStepperProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  decreaseAriaLabel: string;
  increaseAriaLabel: string;
  onChange: (nextValue: number) => void;
}

function DurationStepper({
  id,
  label,
  value,
  min,
  max,
  step,
  decreaseAriaLabel,
  increaseAriaLabel,
  onChange,
}: DurationStepperProps) {
  const [draft, setDraft] = useState(String(value));
  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const stopHold = () => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => stopHold, []);

  const startHold = (direction: 1 | -1) => {
    stopHold();
    const applyStep = () => {
      const next = Math.max(min, Math.min(max, valueRef.current + direction * step));
      valueRef.current = next;
      onChange(next);
    };
    applyStep();
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(applyStep, 110);
    }, 360);
  };

  const commitDraft = () => {
    const parsed = Number.parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    setDraft(String(clamped));
    onChange(clamped);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-semibold text-[var(--ink-primary)]">
          {label}
        </label>
        <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
          {min}–{max}m
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={value <= min}
          aria-label={decreaseAriaLabel}
          onPointerDown={() => startHold(-1)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onChange(Math.max(min, value - step));
            }
          }}
          className="min-w-[44px] min-h-[44px] rounded-[13px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] disabled:opacity-40 flex items-center justify-center hover:border-[var(--brand-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
        >
          <Minus size={15} aria-hidden="true" />
        </button>

        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            const parsed = Number.parseInt(e.target.value, 10);
            if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
              onChange(parsed);
            }
          }}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft();
            }
          }}
          className="w-full min-h-[44px] px-2 text-center rounded-[13px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base font-mono-tabular font-semibold text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
        />

        <button
          type="button"
          disabled={value >= max}
          aria-label={increaseAriaLabel}
          onPointerDown={() => startHold(1)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onChange(Math.min(max, value + step));
            }
          }}
          className="min-w-[44px] min-h-[44px] rounded-[13px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] disabled:opacity-40 flex items-center justify-center hover:border-[var(--brand-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
        >
          <Plus size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function PomodoroTimer({
  variant = 'compact',
  controller,
  todayMinutesLogged,
  activeTasks = [],
  onClearTask,
}: PomodoroTimerProps) {
  const {
    settings,
    session,
    linkedTask,
    remainingMs,
    formattedTime,
    progressRatio,
    statusMessage,
    phaseAnnouncement,
    activePreset,
    focusSuggestion,
    updatePomodoroSettings,
    applyPreset,
    toggleStartPause,
    resetSession,
    adjustActiveMinutes,
    skipBreak,
    finishEarly,
    recordDistraction,
    applySettingsToActive,
    onSelectTask,
  } = controller;

  const [settingsOpen, setSettingsOpen] = useState(variant === 'full');
  const [notifStatus, setNotifStatus] = useState('');

  const isRunning = session.status === 'running';
  const isPaused = session.status === 'paused';
  const isActive = isRunning || isPaused;
  const maxRemainingMs = POMODORO_LIMITS[session.phase].max * 60 * 1000;

  const phaseTitle =
    session.phase === 'focus'
      ? 'Focus'
      : session.phase === 'shortBreak'
        ? 'Short Break'
        : 'Long Break';

  const handleEnableNotifications = async () => {
    const perm = await requestTimerNotificationPermission();
    if (perm === 'granted') {
      setNotifStatus('Phase alerts enabled.');
    } else if (perm === 'denied') {
      setNotifStatus('Browser notifications blocked in settings.');
    } else if (perm === 'unsupported') {
      setNotifStatus('Browser notifications unavailable here.');
    }
  };

  // Keyboard control when focused inside the timer container (Space = start/pause, +/- adjust)
  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (e.code === 'Space' && tag !== 'BUTTON') {
      e.preventDefault();
      toggleStartPause();
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      if (isActive) {
        adjustActiveMinutes(5);
      } else {
        updatePomodoroSettings({
          pomodoroFocusMin: stepPhaseMinutes('focus', settings.pomodoroFocusMin, 1),
        });
      }
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      if (isActive) {
        adjustActiveMinutes(-5);
      } else {
        updatePomodoroSettings({
          pomodoroFocusMin: stepPhaseMinutes('focus', settings.pomodoroFocusMin, -1),
        });
      }
    }
  };

  // Progress ring geometry (generous inner clearance in full mode)
  const ringRadius = variant === 'full' ? 78 : 26;
  const ringStroke = variant === 'full' ? 8 : 5;
  const ringSize = (ringRadius + ringStroke) * 2;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  const settingsChangedWhileActive =
    isActive &&
    Math.round(session.plannedDurationSec / 60) !==
      (session.phase === 'focus'
        ? settings.pomodoroFocusMin
        : session.phase === 'shortBreak'
          ? settings.pomodoroShortBreakMin
          : settings.pomodoroLongBreakMin);

  return (
    <section
      aria-label="Pomodoro Focus Timer"
      onKeyDown={handleContainerKeyDown}
      className={`bento-panel ${
        variant === 'full' ? 'p-5 sm:p-7 space-y-5' : 'p-5 space-y-4'
      }`}
    >
      {/* Polite live region for phase changes ONLY (never ticks every second) */}
      <span className="sr-only" aria-live="polite">
        {phaseAnnouncement}
      </span>

      {/* Header + Presets + Settings Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-8 h-8 rounded-[10px] bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] inline-flex items-center justify-center shrink-0">
              <Timer size={16} aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-[var(--ink-primary)]">
              {variant === 'full' ? 'Focus' : 'Pomodoro'}
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] text-[11px] font-semibold">
              {phaseTitle} · {(session.completedFocusCount % settings.pomodoroSessionsBeforeLong) + 1}/{settings.pomodoroSessionsBeforeLong}
            </span>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)] mt-1 tabular-nums">
            Today: {todayMinutesLogged}m
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen((prev) => !prev)}
          aria-expanded={settingsOpen}
          aria-label="Timer settings"
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[13px] border text-xs font-semibold min-h-[44px] transition-colors ${
            settingsOpen
              ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Settings2 size={14} aria-hidden="true" />
          <span>{settings.pomodoroFocusMin}/{settings.pomodoroShortBreakMin}m</span>
        </button>
      </div>

      {/* Phase switcher when idle */}
      {!isActive && (
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
          {(
            [
              { id: 'focus', label: `Focus (${settings.pomodoroFocusMin}m)` },
              { id: 'shortBreak', label: `Short (${settings.pomodoroShortBreakMin}m)` },
              { id: 'longBreak', label: `Long (${settings.pomodoroLongBreakMin}m)` },
            ] as { id: TimerPhase; label: string }[]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => resetSession(p.id)}
              className={`min-h-[44px] px-2 rounded-full text-xs font-semibold transition-colors ${
                session.phase === p.id
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      {/* Full-mode Task Selector when not running */}
      {variant === 'full' && !isRunning && (
        <div className="text-left">
          <label htmlFor="focus-task-select" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
            Task
          </label>
          <select
            id="focus-task-select"
            value={linkedTask?.id ?? ''}
            onChange={(e) => {
              const found = activeTasks.find((t) => t.id === e.target.value) ?? null;
              onSelectTask(found);
            }}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)]"
          >
            {activeTasks.length === 0 && <option value="">No active tasks</option>}
            {activeTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.estimateMin}m)
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Main Countdown + Ring + Quick -5/+5 Adjusters */}
      <div
        className={`rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] ${
          variant === 'full'
            ? 'p-6 flex flex-col items-center text-center gap-4'
            : 'p-4 space-y-3'
        }`}
      >
        <div
          className={`flex items-center ${
            variant === 'full' ? 'flex-col gap-3' : 'flex-wrap justify-between gap-3'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative inline-flex items-center justify-center shrink-0">
              <svg width={ringSize} height={ringSize} className="-rotate-90" aria-hidden="true">
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={ringRadius}
                  fill="none"
                  stroke="var(--border-hairline)"
                  strokeWidth={ringStroke}
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={ringRadius}
                  fill="none"
                  stroke={session.phase === 'focus' ? 'var(--brand-primary)' : 'var(--mint-stripe-b)'}
                  strokeWidth={ringStroke}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-200"
                />
              </svg>
              {variant === 'full' && (
                <span className="absolute text-[clamp(1.85rem,6vw,2.5rem)] font-bold font-mono-tabular text-[var(--ink-primary)] leading-none">
                  {formattedTime}
                </span>
              )}
            </div>

            {variant === 'compact' && (
              <div className="min-w-0">
                <p className="text-[clamp(1.75rem,6vw,2.25rem)] font-bold font-mono-tabular text-[var(--ink-primary)] leading-none">
                  {formattedTime}
                </p>
                <p className="text-xs text-[var(--ink-secondary)] truncate mt-1">
                  {linkedTask ? linkedTask.title : 'Pick a task'}
                </p>
              </div>
            )}
          </div>

          {variant === 'full' && (
            <p className="text-sm font-semibold text-[var(--ink-primary)] max-w-md truncate">
              {linkedTask ? linkedTask.title : 'Pick a task'}
            </p>
          )}

          {/* Idle inline -5/+5 focus steppers OR Mid-session -5/+5 buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isActive ? (
              <>
                <button
                  type="button"
                  disabled={remainingMs <= 60_000}
                  onClick={() => adjustActiveMinutes(-5)}
                  aria-label="Decrease remaining time by 5 minutes"
                  className="min-w-[44px] min-h-[44px] px-3 rounded-[13px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold tabular-nums disabled:opacity-40 hover:border-[var(--brand-primary)]"
                >
                  -5m
                </button>
                <button
                  type="button"
                  disabled={remainingMs >= maxRemainingMs}
                  onClick={() => adjustActiveMinutes(5)}
                  aria-label="Increase remaining time by 5 minutes"
                  className="min-w-[44px] min-h-[44px] px-3 rounded-[13px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold tabular-nums disabled:opacity-40 hover:border-[var(--brand-primary)]"
                >
                  +5m
                </button>
              </>
            ) : (
              session.phase === 'focus' && (
                <>
                  <button
                    type="button"
                    disabled={settings.pomodoroFocusMin <= POMODORO_LIMITS.focus.min}
                    onClick={() =>
                      updatePomodoroSettings({
                        pomodoroFocusMin: stepPhaseMinutes('focus', settings.pomodoroFocusMin, -1),
                      })
                    }
                    aria-label="Decrease focus time by 5 minutes"
                    className="min-w-[44px] min-h-[44px] px-3 rounded-[13px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold tabular-nums disabled:opacity-40 hover:border-[var(--brand-primary)]"
                  >
                    -5m
                  </button>
                  <button
                    type="button"
                    disabled={settings.pomodoroFocusMin >= POMODORO_LIMITS.focus.max}
                    onClick={() =>
                      updatePomodoroSettings({
                        pomodoroFocusMin: stepPhaseMinutes('focus', settings.pomodoroFocusMin, 1),
                      })
                    }
                    aria-label="Increase focus time by 5 minutes"
                    className="min-w-[44px] min-h-[44px] px-3 rounded-[13px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold tabular-nums disabled:opacity-40 hover:border-[var(--brand-primary)]"
                  >
                    +5m
                  </button>
                </>
              )
            )}
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={toggleStartPause}
            aria-label={isRunning ? 'Pause focus timer' : isPaused ? 'Resume focus timer' : 'Start focus timer'}
            className="min-w-[44px] min-h-[44px] px-5 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            {isRunning ? <Pause size={16} /> : <Play size={16} />}
            <span>{isRunning ? 'Pause' : isPaused ? 'Resume' : 'Start'}</span>
          </button>

          <button
            type="button"
            onClick={() => resetSession()}
            aria-label="Reset focus timer"
            className="min-w-[44px] min-h-[44px] px-3.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw size={15} />
            {variant === 'full' && <span>Reset</span>}
          </button>

          {session.phase !== 'focus' ? (
            <button
              type="button"
              onClick={skipBreak}
              aria-label="Skip break"
              title="Skip break"
              className="min-w-[44px] min-h-[44px] px-3.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-1.5"
            >
              <SkipForward size={15} aria-hidden="true" />
              <span>Skip</span>
            </button>
          ) : (
            linkedTask && (
              <button
                type="button"
                onClick={finishEarly}
                aria-label="Stop and log focus session"
                title="Finish and log elapsed minutes"
                className="min-w-[44px] min-h-[44px] px-3.5 rounded-[14px] border border-[var(--mint-border)] bg-[var(--mint-bg)] text-[var(--mint-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>Finish</span>
              </button>
            )
          )}

          {variant === 'full' && session.phase === 'focus' && (
            <button
              type="button"
              onClick={recordDistraction}
              title="Count distractions"
              className="min-w-[44px] min-h-[44px] px-3.5 rounded-[14px] bg-[var(--q3-bg)] border border-[var(--q3-border)] text-[var(--q3-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <AlertCircle size={15} aria-hidden="true" />
              <span>Distracted ({session.distractedCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Real-data duration suggestion (only shown when >= 3 real sessions exist) */}
      {focusSuggestion && focusSuggestion.suggestedMin !== settings.pomodoroFocusMin && (
        <div className="rounded-xl bg-[var(--q2-bg)] border border-[var(--q2-border)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--q2-ink)]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Sparkles size={14} aria-hidden="true" />
            <span>{focusSuggestion.suggestedMin}m matches past sessions</span>
            <InfoTip
              label="Focus length suggestion"
              text="Based on your longest completed sessions."
            />
          </span>
          <button
            type="button"
            onClick={() => updatePomodoroSettings({ pomodoroFocusMin: focusSuggestion.suggestedMin })}
            className="font-bold underline min-h-[44px] px-1"
          >
            Use {focusSuggestion.suggestedMin}m
          </button>
        </div>
      )}

      {/* Expandable Steppers, Presets & Toggles */}
      {settingsOpen && (
        <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 space-y-4 text-left">
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--ink-secondary)]">
              Presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.values(POMODORO_PRESETS) as (typeof POMODORO_PRESETS)[keyof typeof POMODORO_PRESETS][]).map(
                (preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
                      activePreset === preset.id
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                )
              )}
              <span
                className={`min-h-[44px] px-3.5 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center ${
                  activePreset === ('custom' as TimerPresetId)
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                }`}
              >
                Custom
              </span>
            </div>
          </div>

          {/* 3 Duration Steppers + Cycles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DurationStepper
              id={`focus-len-${variant}`}
              label="Focus"
              value={settings.pomodoroFocusMin}
              min={POMODORO_LIMITS.focus.min}
              max={POMODORO_LIMITS.focus.max}
              step={POMODORO_LIMITS.focus.step}
              decreaseAriaLabel="Decrease focus time by 5 minutes"
              increaseAriaLabel="Increase focus time by 5 minutes"
              onChange={(val) => updatePomodoroSettings({ pomodoroFocusMin: val })}
            />
            <DurationStepper
              id={`short-break-${variant}`}
              label="Short break"
              value={settings.pomodoroShortBreakMin}
              min={POMODORO_LIMITS.shortBreak.min}
              max={POMODORO_LIMITS.shortBreak.max}
              step={POMODORO_LIMITS.shortBreak.step}
              decreaseAriaLabel="Decrease short break by 1 minute"
              increaseAriaLabel="Increase short break by 1 minute"
              onChange={(val) => updatePomodoroSettings({ pomodoroShortBreakMin: val })}
            />
            <DurationStepper
              id={`long-break-${variant}`}
              label="Long break"
              value={settings.pomodoroLongBreakMin}
              min={POMODORO_LIMITS.longBreak.min}
              max={POMODORO_LIMITS.longBreak.max}
              step={POMODORO_LIMITS.longBreak.step}
              decreaseAriaLabel="Decrease long break by 1 minute"
              increaseAriaLabel="Increase long break by 1 minute"
              onChange={(val) => updatePomodoroSettings({ pomodoroLongBreakMin: val })}
            />
            <DurationStepper
              id={`cycles-long-${variant}`}
              label="Sessions"
              value={settings.pomodoroSessionsBeforeLong}
              min={POMODORO_LIMITS.sessionsBeforeLong.min}
              max={POMODORO_LIMITS.sessionsBeforeLong.max}
              step={1}
              decreaseAriaLabel="Decrease sessions before long break"
              increaseAriaLabel="Increase sessions before long break"
              onChange={(val) => updatePomodoroSettings({ pomodoroSessionsBeforeLong: val })}
            />
          </div>

          {settingsChangedWhileActive && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs">
              <span className="text-[var(--ink-secondary)]">
                Applies next phase.
              </span>
              <button
                type="button"
                onClick={applySettingsToActive}
                className="font-semibold text-[var(--brand-primary)] hover:underline min-h-[44px] px-1"
              >
                Apply now
              </button>
            </div>
          )}

          {/* Auto-start & Sound & Notification Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] cursor-pointer min-h-[44px]">
              <span className="font-medium text-[var(--ink-primary)]">Auto breaks</span>
              <input
                type="checkbox"
                checked={settings.pomodoroAutoStartBreaks}
                onChange={(e) =>
                  updatePomodoroSettings({ pomodoroAutoStartBreaks: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--brand-primary)]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] cursor-pointer min-h-[44px]">
              <span className="font-medium text-[var(--ink-primary)]">Auto focus</span>
              <input
                type="checkbox"
                checked={settings.pomodoroAutoStartNext}
                onChange={(e) =>
                  updatePomodoroSettings({ pomodoroAutoStartNext: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--brand-primary)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() =>
                  updatePomodoroSettings({ pomodoroSoundEnabled: !settings.pomodoroSoundEnabled })
                }
                aria-label={settings.pomodoroSoundEnabled ? 'Mute phase chime' : 'Enable phase chime'}
                title={settings.pomodoroSoundEnabled ? 'Mute' : 'Unmute'}
                className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--ink-primary)]"
              >
                {settings.pomodoroSoundEnabled ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
              </button>
              <label htmlFor={`timer-vol-${variant}`} className="sr-only">
                Chime volume
              </label>
              <input
                id={`timer-vol-${variant}`}
                type="range"
                min={0}
                max={100}
                value={settings.pomodoroSoundVolume}
                disabled={!settings.pomodoroSoundEnabled}
                onChange={(e) =>
                  updatePomodoroSettings({ pomodoroSoundVolume: Number(e.target.value) })
                }
                className="w-28 accent-[var(--brand-primary)]"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleEnableNotifications()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] min-h-[44px]"
            >
              <Bell size={14} aria-hidden="true" />
              <span>Alerts</span>
            </button>
          </div>
          {notifStatus && <p className="text-[11px] text-[var(--ink-muted)]">{notifStatus}</p>}
        </div>
      )}

      {(statusMessage || linkedTask) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--ink-muted)]">
            {statusMessage || 'Tracks elapsed focus time.'}
          </span>
          {linkedTask && onClearTask && !isRunning && (
            <button
              type="button"
              onClick={onClearTask}
              className="text-[var(--brand-primary)] font-medium hover:underline shrink-0 min-h-[44px] px-1"
            >
              Unlink
            </button>
          )}
        </div>
      )}
    </section>
  );
}
