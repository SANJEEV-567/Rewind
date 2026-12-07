import { TimeLog } from '../types/rewind';

export type TimerPhase = 'focus' | 'shortBreak' | 'longBreak';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type TimerPresetId = 'classic' | 'deep' | 'sprint' | 'custom';

export interface PomodoroSettings {
  pomodoroFocusMin: number;
  pomodoroShortBreakMin: number;
  pomodoroLongBreakMin: number;
  pomodoroSessionsBeforeLong: number;
  pomodoroAutoStartBreaks: boolean;
  pomodoroAutoStartNext: boolean;
  pomodoroSoundEnabled: boolean;
  pomodoroSoundVolume: number;
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  pomodoroFocusMin: 25,
  pomodoroShortBreakMin: 5,
  pomodoroLongBreakMin: 15,
  pomodoroSessionsBeforeLong: 4,
  pomodoroAutoStartBreaks: false,
  pomodoroAutoStartNext: false,
  pomodoroSoundEnabled: true,
  pomodoroSoundVolume: 70,
};

export const POMODORO_LIMITS = {
  focus: { min: 5, max: 120, step: 5, defaultMin: 25 },
  shortBreak: { min: 1, max: 30, step: 1, defaultMin: 5 },
  longBreak: { min: 5, max: 60, step: 1, defaultMin: 15 },
  sessionsBeforeLong: { min: 2, max: 8, step: 1, defaultCount: 4 },
} as const;

export const POMODORO_PRESETS: Record<
  Exclude<TimerPresetId, 'custom'>,
  { id: Exclude<TimerPresetId, 'custom'>; label: string; focusMin: number; shortBreakMin: number; longBreakMin: number }
> = {
  classic: { id: 'classic', label: 'Classic 25/5', focusMin: 25, shortBreakMin: 5, longBreakMin: 15 },
  deep: { id: 'deep', label: 'Deep work 50/10', focusMin: 50, shortBreakMin: 10, longBreakMin: 20 },
  sprint: { id: 'sprint', label: 'Short sprint 15/3', focusMin: 15, shortBreakMin: 3, longBreakMin: 10 },
};

export interface PersistedTimerSession {
  taskId: string | null;
  phase: TimerPhase;
  status: TimerStatus;
  sessionStartedAtIso: string | null;
  segmentStartedAtMs: number | null;
  accumulatedActiveMs: number;
  endAtMs: number | null;
  remainingOnPauseMs: number;
  plannedDurationSec: number;
  completedFocusCount: number;
  distractedCount: number;
}

export function clampPhaseMinutes(phase: TimerPhase, minutes: number): number {
  const rounded = Math.round(minutes);
  const { min, max } = POMODORO_LIMITS[phase];
  if (Number.isNaN(rounded)) return POMODORO_LIMITS[phase].defaultMin;
  return Math.max(min, Math.min(max, rounded));
}

export function clampSessionsBeforeLong(count: number): number {
  const rounded = Math.round(count);
  if (Number.isNaN(rounded)) return POMODORO_LIMITS.sessionsBeforeLong.defaultCount;
  return Math.max(
    POMODORO_LIMITS.sessionsBeforeLong.min,
    Math.min(POMODORO_LIMITS.sessionsBeforeLong.max, rounded)
  );
}

export function stepPhaseMinutes(phase: TimerPhase, currentMin: number, direction: 1 | -1): number {
  const { step } = POMODORO_LIMITS[phase];
  return clampPhaseMinutes(phase, currentMin + direction * step);
}

export function detectTimerPreset(focusMin: number, shortBreakMin: number): TimerPresetId {
  for (const preset of Object.values(POMODORO_PRESETS)) {
    if (preset.focusMin === focusMin && preset.shortBreakMin === shortBreakMin) {
      return preset.id;
    }
  }
  return 'custom';
}

export function getPhaseDurationMinutes(phase: TimerPhase, settings: PomodoroSettings): number {
  if (phase === 'focus') return clampPhaseMinutes('focus', settings.pomodoroFocusMin);
  if (phase === 'shortBreak') return clampPhaseMinutes('shortBreak', settings.pomodoroShortBreakMin);
  return clampPhaseMinutes('longBreak', settings.pomodoroLongBreakMin);
}

export function createIdleSession(
  phase: TimerPhase,
  settings: PomodoroSettings,
  taskId: string | null = null,
  completedFocusCount = 0
): PersistedTimerSession {
  const mins = getPhaseDurationMinutes(phase, settings);
  return {
    taskId,
    phase,
    status: 'idle',
    sessionStartedAtIso: null,
    segmentStartedAtMs: null,
    accumulatedActiveMs: 0,
    endAtMs: null,
    remainingOnPauseMs: mins * 60 * 1000,
    plannedDurationSec: mins * 60,
    completedFocusCount,
    distractedCount: 0,
  };
}

export function computeRemainingMs(session: PersistedTimerSession, nowMs = Date.now()): number {
  if (session.status === 'running' && session.endAtMs !== null) {
    return Math.max(0, session.endAtMs - nowMs);
  }
  if (session.status === 'paused') {
    return Math.max(0, session.remainingOnPauseMs);
  }
  return Math.max(0, session.plannedDurationSec * 1000);
}

export function computeActualElapsedMs(session: PersistedTimerSession, nowMs = Date.now()): number {
  if (session.status === 'running' && session.segmentStartedAtMs !== null) {
    return Math.max(0, session.accumulatedActiveMs + (nowMs - session.segmentStartedAtMs));
  }
  return Math.max(0, session.accumulatedActiveMs);
}

export function startOrResumeSession(
  session: PersistedTimerSession,
  taskId: string | null,
  nowMs = Date.now()
): PersistedTimerSession {
  if (session.status === 'running') return session;
  const remainingMs =
    session.status === 'paused'
      ? Math.max(1000, session.remainingOnPauseMs)
      : session.plannedDurationSec * 1000;

  return {
    ...session,
    taskId: taskId ?? session.taskId,
    status: 'running',
    sessionStartedAtIso: session.sessionStartedAtIso ?? new Date(nowMs).toISOString(),
    segmentStartedAtMs: nowMs,
    endAtMs: nowMs + remainingMs,
    remainingOnPauseMs: remainingMs,
  };
}

export function pauseSession(
  session: PersistedTimerSession,
  nowMs = Date.now()
): PersistedTimerSession {
  if (session.status !== 'running') return session;
  const remainingMs = computeRemainingMs(session, nowMs);
  const elapsedMs = computeActualElapsedMs(session, nowMs);
  return {
    ...session,
    status: 'paused',
    accumulatedActiveMs: elapsedMs,
    segmentStartedAtMs: null,
    endAtMs: null,
    remainingOnPauseMs: remainingMs,
  };
}

export function adjustRunningSessionMinutes(
  session: PersistedTimerSession,
  deltaMinutes: number,
  nowMs = Date.now()
): PersistedTimerSession {
  if (session.status === 'idle') return session;
  const maxMs = POMODORO_LIMITS[session.phase].max * 60 * 1000;
  const minMs = 60 * 1000; // never below 1 minute left
  const currentRem = computeRemainingMs(session, nowMs);
  const nextRem = Math.max(minMs, Math.min(maxMs, currentRem + deltaMinutes * 60 * 1000));
  const nextPlannedSec = Math.max(
    Math.ceil(nextRem / 1000),
    Math.min(
      POMODORO_LIMITS[session.phase].max * 60,
      Math.round((computeActualElapsedMs(session, nowMs) + nextRem) / 1000)
    )
  );

  if (session.status === 'running') {
    return {
      ...session,
      endAtMs: nowMs + nextRem,
      remainingOnPauseMs: nextRem,
      plannedDurationSec: nextPlannedSec,
    };
  }
  return {
    ...session,
    remainingOnPauseMs: nextRem,
    plannedDurationSec: nextPlannedSec,
  };
}

export function getNextPhaseTransition(
  currentPhase: TimerPhase,
  completedFocusCount: number,
  sessionsBeforeLong: number
): { nextPhase: TimerPhase; nextCompletedFocusCount: number } {
  if (currentPhase === 'focus') {
    const nextCount = completedFocusCount + 1;
    const isLong = nextCount % clampSessionsBeforeLong(sessionsBeforeLong) === 0;
    return {
      nextPhase: isLong ? 'longBreak' : 'shortBreak',
      nextCompletedFocusCount: nextCount,
    };
  }
  return {
    nextPhase: 'focus',
    nextCompletedFocusCount: completedFocusCount,
  };
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function suggestFocusMinutesFromLogs(timeLogs: TimeLog[]): {
  suggestedMin: number;
  sampleCount: number;
} | null {
  const durationsMin = timeLogs
    .map((log) => (Date.parse(log.endedAt) - Date.parse(log.startedAt)) / 60_000)
    .filter((mins) => Number.isFinite(mins) && mins >= 5 && mins <= 180)
    .sort((a, b) => a - b);

  if (durationsMin.length < 3) {
    return null;
  }

  const p75Idx = Math.min(
    durationsMin.length - 1,
    Math.floor((durationsMin.length - 1) * 0.75)
  );
  const raw = durationsMin[p75Idx];
  const roundedTo5 = Math.round(raw / 5) * 5;
  return {
    suggestedMin: clampPhaseMinutes('focus', roundedTo5),
    sampleCount: durationsMin.length,
  };
}

const sessionStorageKey = (userId: string) => `rewind:timer-session:v2:${userId}`;
const settingsStorageKey = (userId: string) => `rewind:timer-settings:v2:${userId}`;

export function loadPersistedTimerSession(userId?: string | null): PersistedTimerSession | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(sessionStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerSession>;
    if (
      !parsed ||
      !['focus', 'shortBreak', 'longBreak'].includes(String(parsed.phase)) ||
      !['idle', 'running', 'paused'].includes(String(parsed.status))
    ) {
      return null;
    }
    return {
      taskId: typeof parsed.taskId === 'string' ? parsed.taskId : null,
      phase: parsed.phase as TimerPhase,
      status: parsed.status as TimerStatus,
      sessionStartedAtIso:
        typeof parsed.sessionStartedAtIso === 'string' ? parsed.sessionStartedAtIso : null,
      segmentStartedAtMs:
        typeof parsed.segmentStartedAtMs === 'number' ? parsed.segmentStartedAtMs : null,
      accumulatedActiveMs:
        typeof parsed.accumulatedActiveMs === 'number' ? Math.max(0, parsed.accumulatedActiveMs) : 0,
      endAtMs: typeof parsed.endAtMs === 'number' ? parsed.endAtMs : null,
      remainingOnPauseMs:
        typeof parsed.remainingOnPauseMs === 'number' ? Math.max(0, parsed.remainingOnPauseMs) : 0,
      plannedDurationSec:
        typeof parsed.plannedDurationSec === 'number' ? Math.max(60, parsed.plannedDurationSec) : 1500,
      completedFocusCount:
        typeof parsed.completedFocusCount === 'number' ? Math.max(0, parsed.completedFocusCount) : 0,
      distractedCount:
        typeof parsed.distractedCount === 'number' ? Math.max(0, parsed.distractedCount) : 0,
    };
  } catch {
    return null;
  }
}

export function savePersistedTimerSession(
  session: PersistedTimerSession | null,
  userId?: string | null
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    if (!session || session.status === 'idle') {
      window.localStorage.removeItem(sessionStorageKey(userId));
    } else {
      window.localStorage.setItem(sessionStorageKey(userId), JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota restrictions
  }
}

export function loadCachedPomodoroSettings(userId?: string | null): Partial<PomodoroSettings> | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(settingsStorageKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PomodoroSettings>;
  } catch {
    return null;
  }
}

export function saveCachedPomodoroSettings(
  settings: PomodoroSettings,
  userId?: string | null
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(settingsStorageKey(userId), JSON.stringify(settings));
  } catch {
    // Ignore storage quota restrictions
  }
}

export function clearUserTimerStorage(userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.removeItem(sessionStorageKey(userId));
      window.localStorage.removeItem(settingsStorageKey(userId));
    } else {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('rewind:timer-')) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore
  }
}
