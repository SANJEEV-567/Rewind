import { describe, expect, it } from 'vitest';
import {
  adjustRunningSessionMinutes,
  clampPhaseMinutes,
  clampSessionsBeforeLong,
  clearUserTimerStorage,
  computeActualElapsedMs,
  computeRemainingMs,
  createIdleSession,
  DEFAULT_POMODORO_SETTINGS,
  detectTimerPreset,
  getNextPhaseTransition,
  loadCachedPomodoroSettings,
  loadPersistedTimerSession,
  pauseSession,
  saveCachedPomodoroSettings,
  savePersistedTimerSession,
  startOrResumeSession,
  stepPhaseMinutes,
  suggestFocusMinutesFromLogs,
} from './timerEngine';

describe('Pomodoro Timer Engine', () => {
  it('enforces stepper limits, rounding, and phase step increments', () => {
    expect(clampPhaseMinutes('focus', 2)).toBe(5);
    expect(clampPhaseMinutes('focus', 150)).toBe(120);
    expect(clampPhaseMinutes('focus', 27.4)).toBe(27);

    expect(stepPhaseMinutes('focus', 25, 1)).toBe(30);
    expect(stepPhaseMinutes('focus', 5, -1)).toBe(5);
    expect(stepPhaseMinutes('focus', 120, 1)).toBe(120);

    expect(stepPhaseMinutes('shortBreak', 5, 1)).toBe(6);
    expect(stepPhaseMinutes('shortBreak', 1, -1)).toBe(1);
    expect(stepPhaseMinutes('shortBreak', 30, 1)).toBe(30);

    expect(stepPhaseMinutes('longBreak', 15, -1)).toBe(14);
    expect(stepPhaseMinutes('longBreak', 5, -1)).toBe(5);
    expect(stepPhaseMinutes('longBreak', 60, 1)).toBe(60);

    expect(clampSessionsBeforeLong(1)).toBe(2);
    expect(clampSessionsBeforeLong(10)).toBe(8);
  });

  it('switches preset detection to custom automatically on manual edits', () => {
    expect(detectTimerPreset(25, 5)).toBe('classic');
    expect(detectTimerPreset(50, 10)).toBe('deep');
    expect(detectTimerPreset(15, 3)).toBe('sprint');
    expect(detectTimerPreset(35, 5)).toBe('custom');
    expect(detectTimerPreset(25, 7)).toBe('custom');
  });

  it('computes remaining time and real elapsed time accurately from timestamps across pause and sleep', () => {
    const startMs = 1_700_000_000_000;
    const idle = createIdleSession('focus', DEFAULT_POMODORO_SETTINGS, 'task-1', 0);

    // Run for 5 minutes (300s) -> sleep/background jump -> verify exact remaining
    const running = startOrResumeSession(idle, 'task-1', startMs);
    expect(computeRemainingMs(running, startMs + 300_000)).toBe(20 * 60_000);
    expect(computeActualElapsedMs(running, startMs + 300_000)).toBe(300_000);

    // Pause for 10 minutes -> elapsed must stay 5 minutes, remaining stays 20 minutes
    const paused = pauseSession(running, startMs + 300_000);
    expect(computeRemainingMs(paused, startMs + 900_000)).toBe(20 * 60_000);
    expect(computeActualElapsedMs(paused, startMs + 900_000)).toBe(300_000);

    // Resume and advance 2 more minutes -> 7m elapsed, 18m left
    const resumed = startOrResumeSession(paused, 'task-1', startMs + 900_000);
    expect(computeRemainingMs(resumed, startMs + 1_020_000)).toBe(18 * 60_000);
    expect(computeActualElapsedMs(resumed, startMs + 1_020_000)).toBe(7 * 60_000);
  });

  it('clamps mid-session +5/-5 adjustments cleanly (>= 1m left, <= max phase minutes)', () => {
    const nowMs = 1_700_000_000_000;
    const shortIdle = createIdleSession(
      'focus',
      { ...DEFAULT_POMODORO_SETTINGS, pomodoroFocusMin: 5 },
      'task-1',
      0
    );
    const shortRunning = startOrResumeSession(shortIdle, 'task-1', nowMs);

    // 3m left -> -5m must clamp to 1m (60,000ms) left, never 0 or negative
    const minusClamped = adjustRunningSessionMinutes(shortRunning, -5, nowMs + 120_000);
    expect(computeRemainingMs(minusClamped, nowMs + 120_000)).toBe(60_000);

    const maxIdle = createIdleSession(
      'focus',
      { ...DEFAULT_POMODORO_SETTINGS, pomodoroFocusMin: 118 },
      'task-1',
      0
    );
    const maxRunning = startOrResumeSession(maxIdle, 'task-1', nowMs);
    const plusClamped = adjustRunningSessionMinutes(maxRunning, 5, nowMs);
    expect(computeRemainingMs(plusClamped, nowMs)).toBe(120 * 60_000);
  });

  it('cycles short breaks and triggers long break after configured session count', () => {
    expect(getNextPhaseTransition('focus', 0, 4)).toEqual({
      nextPhase: 'shortBreak',
      nextCompletedFocusCount: 1,
    });
    expect(getNextPhaseTransition('shortBreak', 1, 4)).toEqual({
      nextPhase: 'focus',
      nextCompletedFocusCount: 1,
    });
    expect(getNextPhaseTransition('focus', 3, 4)).toEqual({
      nextPhase: 'longBreak',
      nextCompletedFocusCount: 4,
    });
    expect(getNextPhaseTransition('longBreak', 4, 4)).toEqual({
      nextPhase: 'focus',
      nextCompletedFocusCount: 4,
    });
  });

  it('suggests focus length only when >= 3 real sessions exist', () => {
    expect(
      suggestFocusMinutesFromLogs([
        {
          id: '1',
          taskId: 't1',
          userId: 'u1',
          startedAt: '2026-12-07T08:00:00Z',
          endedAt: '2026-12-07T08:40:00Z',
        },
      ])
    ).toBeNull();

    const suggestion = suggestFocusMinutesFromLogs([
      {
        id: '1',
        taskId: 't1',
        userId: 'u1',
        startedAt: '2026-12-07T08:00:00Z',
        endedAt: '2026-12-07T08:25:00Z',
      },
      {
        id: '2',
        taskId: 't1',
        userId: 'u1',
        startedAt: '2026-12-07T09:00:00Z',
        endedAt: '2026-12-07T09:42:00Z',
      },
      {
        id: '3',
        taskId: 't1',
        userId: 'u1',
        startedAt: '2026-12-07T10:00:00Z',
        endedAt: '2026-12-07T10:40:00Z',
      },
    ]);
    expect(suggestion).toEqual({ suggestedMin: 40, sampleCount: 3 });
  });

  it('scopes timer settings and active session strictly by userId and clears cleanly on logout', () => {
    const store = new Map<string, string>();
    const fakeWindow = {
      localStorage: {
        get length() {
          return store.size;
        },
        key(index: number) {
          return Array.from(store.keys())[index] ?? null;
        },
        getItem(k: string) {
          return store.get(k) ?? null;
        },
        setItem(k: string, v: string) {
          store.set(k, v);
        },
        removeItem(k: string) {
          store.delete(k);
        },
      },
    };
    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = fakeWindow;

    try {
      const settingsA = { ...DEFAULT_POMODORO_SETTINGS, pomodoroFocusMin: 50 };
      const settingsB = { ...DEFAULT_POMODORO_SETTINGS, pomodoroFocusMin: 15 };
      saveCachedPomodoroSettings(settingsA, 'user-a');
      saveCachedPomodoroSettings(settingsB, 'user-b');

      const sessA = startOrResumeSession(
        createIdleSession('focus', settingsA, 'task-a', 0),
        'task-a',
        1_000_000
      );
      savePersistedTimerSession(sessA, 'user-a');

      expect(loadCachedPomodoroSettings('user-a')?.pomodoroFocusMin).toBe(50);
      expect(loadCachedPomodoroSettings('user-b')?.pomodoroFocusMin).toBe(15);
      expect(loadPersistedTimerSession('user-a')?.taskId).toBe('task-a');
      expect(loadPersistedTimerSession('user-b')).toBeNull();
      expect(loadPersistedTimerSession(null)).toBeNull();

      clearUserTimerStorage('user-a');
      expect(loadPersistedTimerSession('user-a')).toBeNull();
      expect(loadCachedPomodoroSettings('user-a')).toBeNull();
      expect(loadCachedPomodoroSettings('user-b')?.pomodoroFocusMin).toBe(15);
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = originalWindow;
      }
    }
  });
});
