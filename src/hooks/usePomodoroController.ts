import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  adjustRunningSessionMinutes,
  clampPhaseMinutes,
  clampSessionsBeforeLong,
  computeActualElapsedMs,
  computeRemainingMs,
  createIdleSession,
  DEFAULT_POMODORO_SETTINGS,
  detectTimerPreset,
  formatMmSs,
  getNextPhaseTransition,
  getPhaseDurationMinutes,
  loadCachedPomodoroSettings,
  loadPersistedTimerSession,
  pauseSession,
  PersistedTimerSession,
  POMODORO_PRESETS,
  PomodoroSettings,
  saveCachedPomodoroSettings,
  savePersistedTimerSession,
  startOrResumeSession,
  suggestFocusMinutesFromLogs,
  TimerPhase,
  TimerPresetId,
} from '../lib/timerEngine';
import { playPhaseChime, sendPhaseNotification } from '../lib/timerAlerts';
import { Task, TimeLog, UserProfile } from '../types/rewind';

interface UsePomodoroControllerArgs {
  profile: UserProfile | null;
  tasks: Task[];
  timeLogs: TimeLog[];
  activeTimerTask: Task | null;
  onSelectTask: (task: Task | null) => void;
  onUpdateSettings: (updates: Partial<UserProfile>) => void;
  onLogFocusSession: (
    taskId: string,
    startedAt: string,
    endedAt: string,
    distractedCount: number
  ) => void;
}

const DEFAULT_DOCUMENT_TITLE = 'Rewind — Stop firefighting. Start planning.';

export function usePomodoroController({
  profile,
  tasks,
  timeLogs,
  activeTimerTask,
  onSelectTask,
  onUpdateSettings,
  onLogFocusSession,
}: UsePomodoroControllerArgs) {
  const userId = profile?.id ?? null;

  // Merge user-scoped cached local settings + synced profile settings for instant load
  const [settings, setSettings] = useState<PomodoroSettings>(() => {
    const cached = loadCachedPomodoroSettings(userId);
    return {
      pomodoroFocusMin: clampPhaseMinutes('focus', cached?.pomodoroFocusMin ?? DEFAULT_POMODORO_SETTINGS.pomodoroFocusMin),
      pomodoroShortBreakMin: clampPhaseMinutes('shortBreak', cached?.pomodoroShortBreakMin ?? DEFAULT_POMODORO_SETTINGS.pomodoroShortBreakMin),
      pomodoroLongBreakMin: clampPhaseMinutes('longBreak', cached?.pomodoroLongBreakMin ?? DEFAULT_POMODORO_SETTINGS.pomodoroLongBreakMin),
      pomodoroSessionsBeforeLong: clampSessionsBeforeLong(cached?.pomodoroSessionsBeforeLong ?? DEFAULT_POMODORO_SETTINGS.pomodoroSessionsBeforeLong),
      pomodoroAutoStartBreaks: cached?.pomodoroAutoStartBreaks ?? DEFAULT_POMODORO_SETTINGS.pomodoroAutoStartBreaks,
      pomodoroAutoStartNext: cached?.pomodoroAutoStartNext ?? DEFAULT_POMODORO_SETTINGS.pomodoroAutoStartNext,
      pomodoroSoundEnabled: cached?.pomodoroSoundEnabled ?? DEFAULT_POMODORO_SETTINGS.pomodoroSoundEnabled,
      pomodoroSoundVolume: cached?.pomodoroSoundVolume ?? DEFAULT_POMODORO_SETTINGS.pomodoroSoundVolume,
    };
  });

  const [session, setSession] = useState<PersistedTimerSession>(() => {
    const persisted = loadPersistedTimerSession(userId);
    if (persisted) return persisted;
    return createIdleSession('focus', DEFAULT_POMODORO_SETTINGS, activeTimerTask?.id ?? null, 0);
  });

  const prevUserIdRef = useRef<string | null>(userId);
  const lastCloudSessionJsonRef = useRef<string>('null');

  // Sync from server profile when loaded/updated AND reset cleanly on user switch / logout
  useEffect(() => {
    if (!profile) {
      if (prevUserIdRef.current !== null) {
        prevUserIdRef.current = null;
        lastCloudSessionJsonRef.current = 'null';
        setSettings(DEFAULT_POMODORO_SETTINGS);
        setSession(createIdleSession('focus', DEFAULT_POMODORO_SETTINGS, null, 0));
        setStatusMessage('');
        document.title = DEFAULT_DOCUMENT_TITLE;
      }
      return;
    }

    const synced: PomodoroSettings = {
      pomodoroFocusMin: clampPhaseMinutes('focus', profile.pomodoroFocusMin ?? 25),
      pomodoroShortBreakMin: clampPhaseMinutes('shortBreak', profile.pomodoroShortBreakMin ?? 5),
      pomodoroLongBreakMin: clampPhaseMinutes('longBreak', profile.pomodoroLongBreakMin ?? 15),
      pomodoroSessionsBeforeLong: clampSessionsBeforeLong(profile.pomodoroSessionsBeforeLong ?? 4),
      pomodoroAutoStartBreaks: profile.pomodoroAutoStartBreaks ?? false,
      pomodoroAutoStartNext: profile.pomodoroAutoStartNext ?? false,
      pomodoroSoundEnabled: profile.pomodoroSoundEnabled ?? true,
      pomodoroSoundVolume: profile.pomodoroSoundVolume ?? 70,
    };
    setSettings(synced);
    saveCachedPomodoroSettings(synced, profile.id);

    const userChanged = prevUserIdRef.current !== profile.id;
    prevUserIdRef.current = profile.id;

    const prevHadCloudSession = lastCloudSessionJsonRef.current !== 'null';
    const cloudSession = profile.activeTimerSession ?? null;
    const cloudJson = JSON.stringify(cloudSession);
    if (userChanged || cloudJson !== lastCloudSessionJsonRef.current) {
      lastCloudSessionJsonRef.current = cloudJson;
      if (cloudSession && cloudSession.status !== 'idle') {
        setSession(cloudSession as PersistedTimerSession);
        savePersistedTimerSession(cloudSession as PersistedTimerSession, profile.id);
      } else if (userChanged) {
        const localForUser = loadPersistedTimerSession(profile.id);
        setSession(localForUser ?? createIdleSession('focus', synced, null, 0));
      } else if (prevHadCloudSession) {
        // Another device stopped or reset the active session in the cloud
        const resetIdle = createIdleSession('focus', synced, null, 0);
        setSession(resetIdle);
        savePersistedTimerSession(null, profile.id);
        document.title = DEFAULT_DOCUMENT_TITLE;
      }
    }
  }, [
    profile?.id,
    profile?.pomodoroFocusMin,
    profile?.pomodoroShortBreakMin,
    profile?.pomodoroLongBreakMin,
    profile?.pomodoroSessionsBeforeLong,
    profile?.pomodoroAutoStartBreaks,
    profile?.pomodoroAutoStartNext,
    profile?.pomodoroSoundEnabled,
    profile?.pomodoroSoundVolume,
    profile?.activeTimerSession,
  ]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [statusMessage, setStatusMessage] = useState('');
  const [phaseAnnouncement, setPhaseAnnouncement] = useState('');

  const onLogRef = useRef(onLogFocusSession);
  onLogRef.current = onLogFocusSession;

  const onUpdateSettingsRef = useRef(onUpdateSettings);
  onUpdateSettingsRef.current = onUpdateSettings;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  // Keep user-scoped session persisted locally AND synced to cloud Postgres on active transitions
  useEffect(() => {
    if (!userId) return;
    savePersistedTimerSession(session, userId);
    const snapshot = session.status === 'idle' ? null : session;
    const nextJson = JSON.stringify(snapshot);
    if (nextJson !== lastCloudSessionJsonRef.current) {
      lastCloudSessionJsonRef.current = nextJson;
      onUpdateSettingsRef.current({ activeTimerSession: snapshot });
    }
  }, [session, userId]);

  // Sync idle duration when settings change cleanly (WITHOUT disturbing running/paused sessions)
  useEffect(() => {
    setSession((prev) => {
      if (prev.status !== 'idle') return prev;
      const mins = getPhaseDurationMinutes(prev.phase, settings);
      return {
        ...prev,
        plannedDurationSec: mins * 60,
        remainingOnPauseMs: mins * 60 * 1000,
      };
    });
  }, [
    settings.pomodoroFocusMin,
    settings.pomodoroShortBreakMin,
    settings.pomodoroLongBreakMin,
  ]);

  // Keep linked task synced when starting from a TaskCard play button while idle
  useEffect(() => {
    if (!activeTimerTask) return;
    setSession((prev) => {
      if (prev.status !== 'idle' && prev.taskId) return prev;
      return { ...prev, taskId: activeTimerTask.id };
    });
  }, [activeTimerTask]);

  const linkedTask = useMemo(() => {
    const targetId = session.taskId ?? activeTimerTask?.id ?? null;
    if (!targetId) return activeTimerTask;
    return tasks.find((t) => t.id === targetId) ?? activeTimerTask;
  }, [session.taskId, activeTimerTask, tasks]);

  // Timestamp-based ticker + visibilitychange wake-up sync
  useEffect(() => {
    if (session.status !== 'running') return;
    const tick = () => setNowMs(Date.now());
    tick();
    const intervalId = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [session.status]);

  const completePhase = useCallback(
    (current: PersistedTimerSession, completedAtMs: number) => {
      const s = settingsRef.current;
      const currentTaskId = current.taskId;

      if (current.phase === 'focus' && currentTaskId && current.sessionStartedAtIso) {
        const elapsedMs = computeActualElapsedMs(current, completedAtMs);
        const startMs = Math.max(0, completedAtMs - Math.max(60_000, elapsedMs));
        onLogRef.current(
          currentTaskId,
          new Date(startMs).toISOString(),
          new Date(completedAtMs).toISOString(),
          current.distractedCount
        );
        const minsLogged = Math.max(1, Math.round(elapsedMs / 60_000));
        const taskTitle = tasksRef.current.find((t) => t.id === currentTaskId)?.title;
        setStatusMessage(
          taskTitle ? `Logged ${minsLogged}m to "${taskTitle}".` : `Logged ${minsLogged}m focus session.`
        );
      }

      if (s.pomodoroSoundEnabled) {
        playPhaseChime(s.pomodoroSoundVolume);
      }

      const { nextPhase, nextCompletedFocusCount } = getNextPhaseTransition(
        current.phase,
        current.completedFocusCount,
        s.pomodoroSessionsBeforeLong
      );

      const phaseLabel =
        current.phase === 'focus'
          ? nextPhase === 'longBreak'
            ? 'Focus session complete. Time for a long break.'
            : 'Focus session complete. Time for a short break.'
          : 'Break complete. Ready for your next focus session.';

      sendPhaseNotification('Rewind Timer', phaseLabel);
      setPhaseAnnouncement(phaseLabel);

      const shouldAutoStart =
        (current.phase === 'focus' && s.pomodoroAutoStartBreaks) ||
        (current.phase !== 'focus' && s.pomodoroAutoStartNext);

      const nextBase = createIdleSession(
        nextPhase,
        s,
        currentTaskId,
        nextCompletedFocusCount
      );
      return shouldAutoStart
        ? startOrResumeSession(nextBase, currentTaskId, completedAtMs)
        : nextBase;
    },
    []
  );

  // Detect natural phase completion based on endAtMs <= nowMs (including after sleep/refresh!)
  useEffect(() => {
    if (session.status !== 'running' || session.endAtMs === null) return;
    if (nowMs < session.endAtMs) return;
    const completedAtMs = session.endAtMs;
    setSession((prev) => {
      if (prev.status !== 'running' || prev.endAtMs === null || nowMs < prev.endAtMs) {
        return prev;
      }
      return completePhase(prev, completedAtMs);
    });
  }, [nowMs, session.status, session.endAtMs, completePhase]);

  const remainingMs = computeRemainingMs(session, nowMs);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalSec = Math.max(1, session.plannedDurationSec);
  const progressRatio = Math.max(0, Math.min(1, 1 - remainingMs / (totalSec * 1000)));
  const formattedTime = formatMmSs(remainingSec);

  // Browser tab title live update
  useEffect(() => {
    if (session.status === 'running' || session.status === 'paused') {
      const phaseTag =
        session.phase === 'focus'
          ? ''
          : session.phase === 'shortBreak'
            ? 'Break · '
            : 'Long Break · ';
      document.title = `${formattedTime} ${phaseTag}Rewind`;
    } else {
      document.title = DEFAULT_DOCUMENT_TITLE;
    }
    return () => {
      document.title = DEFAULT_DOCUMENT_TITLE;
    };
  }, [session.status, session.phase, formattedTime]);

  const updatePomodoroSettings = useCallback(
    (patch: Partial<PomodoroSettings>) => {
      setSettings((prev) => {
        const next: PomodoroSettings = {
          pomodoroFocusMin:
            patch.pomodoroFocusMin !== undefined
              ? clampPhaseMinutes('focus', patch.pomodoroFocusMin)
              : prev.pomodoroFocusMin,
          pomodoroShortBreakMin:
            patch.pomodoroShortBreakMin !== undefined
              ? clampPhaseMinutes('shortBreak', patch.pomodoroShortBreakMin)
              : prev.pomodoroShortBreakMin,
          pomodoroLongBreakMin:
            patch.pomodoroLongBreakMin !== undefined
              ? clampPhaseMinutes('longBreak', patch.pomodoroLongBreakMin)
              : prev.pomodoroLongBreakMin,
          pomodoroSessionsBeforeLong:
            patch.pomodoroSessionsBeforeLong !== undefined
              ? clampSessionsBeforeLong(patch.pomodoroSessionsBeforeLong)
              : prev.pomodoroSessionsBeforeLong,
          pomodoroAutoStartBreaks:
            patch.pomodoroAutoStartBreaks ?? prev.pomodoroAutoStartBreaks,
          pomodoroAutoStartNext:
            patch.pomodoroAutoStartNext ?? prev.pomodoroAutoStartNext,
          pomodoroSoundEnabled:
            patch.pomodoroSoundEnabled ?? prev.pomodoroSoundEnabled,
          pomodoroSoundVolume:
            patch.pomodoroSoundVolume !== undefined
              ? Math.max(0, Math.min(100, Math.round(patch.pomodoroSoundVolume)))
              : prev.pomodoroSoundVolume,
        };
        saveCachedPomodoroSettings(next, profile?.id);
        if (profile) {
          onUpdateSettings(next);
        }
        return next;
      });
    },
    [profile, onUpdateSettings]
  );

  const applyPreset = useCallback(
    (presetId: Exclude<TimerPresetId, 'custom'>) => {
      const preset = POMODORO_PRESETS[presetId];
      updatePomodoroSettings({
        pomodoroFocusMin: preset.focusMin,
        pomodoroShortBreakMin: preset.shortBreakMin,
        pomodoroLongBreakMin: preset.longBreakMin,
      });
    },
    [updatePomodoroSettings]
  );

  const toggleStartPause = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setStatusMessage('');
    setSession((prev) => {
      if (prev.status === 'running') {
        return pauseSession(prev, now);
      }
      const next = startOrResumeSession(prev, linkedTask?.id ?? null, now);
      if (prev.status === 'idle') {
        const label =
          next.phase === 'focus'
            ? 'Focus session started.'
            : next.phase === 'shortBreak'
              ? 'Short break started.'
              : 'Long break started.';
        setPhaseAnnouncement(label);
      }
      return next;
    });
  }, [linkedTask?.id]);

  const resetSession = useCallback(
    (phaseOverride?: TimerPhase) => {
      setStatusMessage('');
      setSession((prev) =>
        createIdleSession(
          phaseOverride ?? prev.phase,
          settingsRef.current,
          linkedTask?.id ?? prev.taskId,
          prev.completedFocusCount
        )
      );
    },
    [linkedTask?.id]
  );

  const adjustActiveMinutes = useCallback((deltaMinutes: number) => {
    const now = Date.now();
    setNowMs(now);
    setSession((prev) => adjustRunningSessionMinutes(prev, deltaMinutes, now));
  }, []);

  const skipBreak = useCallback(() => {
    setStatusMessage('Break skipped. Ready to focus.');
    setPhaseAnnouncement('Break skipped. Focus phase ready.');
    setSession((prev) =>
      createIdleSession(
        'focus',
        settingsRef.current,
        linkedTask?.id ?? prev.taskId,
        prev.completedFocusCount
      )
    );
  }, [linkedTask?.id]);

  const finishEarly = useCallback(() => {
    const now = Date.now();
    setSession((prev) => {
      const elapsedMs = computeActualElapsedMs(prev, now);
      const taskId = prev.taskId ?? linkedTask?.id ?? null;
      if (prev.phase === 'focus' && taskId && (elapsedMs >= 1000 || prev.sessionStartedAtIso)) {
        // Log actual elapsed timestamps; ensure end > start cleanly
        const safeElapsedMs = Math.max(1000, elapsedMs);
        const startedAt = new Date(now - safeElapsedMs).toISOString();
        const endedAt = new Date(now).toISOString();
        const minsLogged = Math.max(1, Math.round(safeElapsedMs / 60_000));
        onLogRef.current(taskId, startedAt, endedAt, prev.distractedCount);
        const taskTitle = tasksRef.current.find((t) => t.id === taskId)?.title;
        setStatusMessage(
          taskTitle
            ? `Logged ${minsLogged}m elapsed to "${taskTitle}".`
            : `Logged ${minsLogged}m elapsed focus time.`
        );
      } else {
        setStatusMessage('Select Play on a task and start the timer first.');
      }

      const { nextPhase, nextCompletedFocusCount } =
        prev.phase === 'focus' && elapsedMs >= 1000
          ? getNextPhaseTransition(
              prev.phase,
              prev.completedFocusCount,
              settingsRef.current.pomodoroSessionsBeforeLong
            )
          : { nextPhase: 'focus' as TimerPhase, nextCompletedFocusCount: prev.completedFocusCount };

      setPhaseAnnouncement(`Finished early. Switched to ${nextPhase}.`);
      return createIdleSession(nextPhase, settingsRef.current, taskId, nextCompletedFocusCount);
    });
  }, [linkedTask?.id]);

  const recordDistraction = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      distractedCount: prev.distractedCount + 1,
    }));
  }, []);

  const applySettingsToActive = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setSession((prev) => {
      const mins = getPhaseDurationMinutes(prev.phase, settingsRef.current);
      const next = createIdleSession(
        prev.phase,
        settingsRef.current,
        prev.taskId ?? linkedTask?.id ?? null,
        prev.completedFocusCount
      );
      return prev.status === 'running'
        ? startOrResumeSession({ ...next, plannedDurationSec: mins * 60 }, next.taskId, now)
        : next;
    });
  }, [linkedTask?.id]);

  const activePreset = useMemo(
    () => detectTimerPreset(settings.pomodoroFocusMin, settings.pomodoroShortBreakMin),
    [settings.pomodoroFocusMin, settings.pomodoroShortBreakMin]
  );

  const focusSuggestion = useMemo(() => suggestFocusMinutesFromLogs(timeLogs), [timeLogs]);

  return {
    settings,
    session,
    linkedTask,
    remainingMs,
    remainingSec,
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
  };
}

export type PomodoroController = ReturnType<typeof usePomodoroController>;
