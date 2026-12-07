import { Suspense, lazy, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AppShell } from './components/AppShell';
import { FeedbackModal } from './components/FeedbackModal';
import { Logo } from './components/Logo';
import { OnboardingModal } from './components/OnboardingModal';
import { QuickAddModal } from './components/QuickAddModal';
import { usePomodoroController } from './hooks/usePomodoroController';
import {
  clearSampleWorkspaceApi,
  createGoalApi,
  createHabitApi,
  createTaskApi,
  deleteAccountApi,
  deleteGoalApi,
  deleteHabitApi,
  deleteTaskApi,
  fetchCurrentSessionApi,
  fetchWorkspace,
  flushOfflineMutations,
  getAuthToken,
  logHabitApi,
  logTimeSessionApi,
  logoutAllSessionsApi,
  logoutSession,
  moveTaskQuadrantApi,
  setAuthToken,
  setSessionExpiredHandler,
  updateSettingsApi,
  updateTaskApi,
  upsertReviewApi,
  upsertSleepLogApi,
  WorkspacePayload,
} from './lib/apiClient';
import { clearOfflineMutations, listOfflineMutations } from './lib/offlineQueue';
import { computeQuadrant, QUADRANT_META, toDateKey } from './lib/rewindLogic';
import { getSupabaseBrowserClient } from './lib/supabaseClient';
import { LandingPage } from './pages/LandingPage';
import {
  AuthCallbackPage,
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
} from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { TodayPage } from './pages/TodayPage';
import {
  GoalCategory,
  Quadrant,
  RewindStoreState,
  RoutePath,
  RoutePathSchema,
  Task,
} from './types/rewind';

// Code-split secondary workspace routes for fast LCP
const MatrixPage = lazy(() => import('./pages/MatrixPage').then((m) => ({ default: m.MatrixPage })));
const PlanPage = lazy(() => import('./pages/PlanPage').then((m) => ({ default: m.PlanPage })));
const FocusPage = lazy(() => import('./pages/FocusPage').then((m) => ({ default: m.FocusPage })));
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const WeekPage = lazy(() => import('./pages/WeekPage').then((m) => ({ default: m.WeekPage })));
const HabitsPage = lazy(() => import('./pages/HabitsPage').then((m) => ({ default: m.HabitsPage })));
const InsightsPage = lazy(() => import('./pages/InsightsPage').then((m) => ({ default: m.InsightsPage })));
const GoalsPage = lazy(() => import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage })));
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const HelpPage = lazy(() => import('./pages/HelpPage').then((m) => ({ default: m.HelpPage })));
const ChangelogPage = lazy(() =>
  import('./pages/ChangelogPage').then((m) => ({ default: m.ChangelogPage }))
);

const PROTECTED_ROUTES: RoutePath[] = [
  '/welcome',
  '/today',
  '/matrix',
  '/plan',
  '/focus',
  '/review',
  '/week',
  '/habits',
  '/insights',
  '/goals',
  '/settings',
  '/help',
  '/changelog',
];

function parseRoute(pathname: string): RoutePath | null {
  const result = RoutePathSchema.safeParse(pathname);
  return result.success ? result.data : null;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <RewindApp />
    </AppErrorBoundary>
  );
}

function RewindApp() {
  const queryClient = useQueryClient();
  const [route, setRoute] = useState<RoutePath | null>(() => parseRoute(window.location.pathname));
  const [redirectAfterLogin, setRedirectAfterLogin] = useState<RoutePath>('/today');
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddQuadrant, setQuickAddQuadrant] = useState<Quadrant>('Q2');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [forceOnboarding, setForceOnboarding] = useState(false);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(null);
  const [mutationBannerError, setMutationBannerError] = useState('');
  const [toastNotice, setToastNotice] = useState<{
    message: string;
    undoAction?: () => void;
  } | null>(null);

  const navigate = (nextRoute: RoutePath) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Bootstrap auth session cleanly (Supabase Auth if configured, else server session)
  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();

    setSessionExpiredHandler(() => {
      setIsAuthenticated(false);
      setAuthNotice('Your session expired. Sign in to keep your unsaved work.');
      const parsedCurrent = parseRoute(window.location.pathname);
      if (parsedCurrent && PROTECTED_ROUTES.includes(parsedCurrent)) {
        setRedirectAfterLogin(parsedCurrent);
        navigate('/login');
      }
    });

    async function initAuth() {
      if (supabase) {
        const [{ data: sessionData }, { data: userData }] = await Promise.all([
          supabase.auth.getSession(),
          supabase.auth.getUser(),
        ]);
        if (!active) return;
        if (sessionData.session?.access_token && userData.user) {
          setAuthToken(sessionData.session.access_token);
          setIsAuthenticated(true);
        } else {
          setAuthToken(null);
          setIsAuthenticated(false);
        }
        setAuthReady(true);
        return;
      }

      if (active) {
        if (getAuthToken()) {
          setIsAuthenticated(true);
        } else {
          const me = await fetchCurrentSessionApi();
          if (active) {
            setIsAuthenticated(Boolean(me?.user));
          }
        }
        if (active) {
          setAuthReady(true);
        }
      }
    }

    void initAuth();

    const sub = supabase?.auth.onAuthStateChange((event, session) => {
      if (session?.access_token) {
        setAuthToken(session.access_token);
        setIsAuthenticated(true);
        void queryClient.invalidateQueries({ queryKey: ['workspace'] });
        if (event === 'PASSWORD_RECOVERY') {
          navigate('/reset-password');
        }
      } else {
        setAuthToken(null);
        setIsAuthenticated(false);
      }
    });

    return () => {
      active = false;
      sub?.data.subscription.unsubscribe();
      setSessionExpiredHandler(null);
    };
  }, [queryClient]);

  // Listen to browser history navigation
  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Protect authenticated routes & keep signed-in users off /login and /signup
  useEffect(() => {
    if (!authReady || !route) return;
    if (PROTECTED_ROUTES.includes(route) && !isAuthenticated) {
      setRedirectAfterLogin(route);
      navigate('/login');
      return;
    }
    if ((route === '/login' || route === '/signup') && isAuthenticated) {
      const target =
        redirectAfterLogin && redirectAfterLogin !== '/login' && redirectAfterLogin !== '/signup'
          ? redirectAfterLogin
          : '/today';
      navigate(target);
    }
  }, [authReady, route, isAuthenticated, redirectAfterLogin]);

  // TanStack Query: fetch full workspace state from backend
  const workspaceQuery = useQuery<WorkspacePayload>({
    queryKey: ['workspace'],
    queryFn: fetchWorkspace,
    enabled: authReady && isAuthenticated,
    staleTime: 30_000,
  });

  // Supabase Realtime subscription on `tasks` so changes sync across devices immediately
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const userId = workspaceQuery.data?.profile.id;
    if (!supabase || !userId || !isAuthenticated) return;

    const channel = supabase
      .channel(`rewind-tasks-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['workspace'] });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [workspaceQuery.data?.profile.id, isAuthenticated, queryClient]);

  // Online/offline detection & IndexedDB queue flush on reconnect
  useEffect(() => {
    const refreshQueueCount = async () => {
      const items = await listOfflineMutations();
      setPendingSyncCount(items.length);
    };
    void refreshQueueCount();

    const onOnline = async () => {
      setIsOnline(true);
      await flushOfflineMutations();
      await refreshQueueCount();
      void queryClient.invalidateQueries({ queryKey: ['workspace'] });
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [queryClient]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const theme = workspaceQuery.data?.profile.theme ?? 'light';
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [workspaceQuery.data?.profile.theme]);

  // Helper for optimistic workspace updates with rollback on error
  const runOptimistic = async <T,>(
    updater: (prev: WorkspacePayload) => WorkspacePayload,
    action: () => Promise<T>
  ) => {
    setMutationBannerError('');
    await queryClient.cancelQueries({ queryKey: ['workspace'] });
    const previous = queryClient.getQueryData<WorkspacePayload>(['workspace']);
    if (previous) {
      queryClient.setQueryData<WorkspacePayload>(['workspace'], updater(previous));
    }

    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ['workspace'] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      if (msg === 'OFFLINE_QUEUED') {
        const items = await listOfflineMutations();
        setPendingSyncCount(items.length);
        return;
      }
      if (previous) {
        queryClient.setQueryData<WorkspacePayload>(['workspace'], previous);
      }
      setMutationBannerError(msg);
    }
  };

  // Mutations
  const createTasksMutation = useMutation({
    mutationFn: async (
      items: {
        title: string;
        notes: string;
        urgent: boolean;
        important: boolean;
        dueAt: string | null;
        estimateMin: number;
        goalId?: string | null;
      }[]
    ) => {
      const nowIso = new Date().toISOString();
      const tasksWithIds = items.map((item, idx) => ({
        ...item,
        id: `task-${Date.now()}-${idx}`,
        createdAt: nowIso,
      }));

      await runOptimistic(
        (prev) => ({
          ...prev,
          tasks: [
            ...tasksWithIds.map((it) => ({
              id: it.id,
              userId: prev.profile.id,
              title: it.title,
              notes: it.notes,
              urgent: it.urgent,
              important: it.important,
              quadrant: computeQuadrant(it.urgent, it.important),
              dueAt: it.dueAt,
              estimateMin: it.estimateMin,
              status: 'todo' as const,
              carriedCount: 0,
              completedAt: null,
              createdAt: it.createdAt,
              goalId: it.goalId ?? null,
            })),
            ...prev.tasks,
          ],
        }),
        async () => {
          for (const item of tasksWithIds) {
            await createTaskApi(item);
          }
        }
      );
    },
  });

  const handleToggleTaskDone = (taskId: string) => {
    const current = workspaceQuery.data?.tasks.find((t) => t.id === taskId);
    if (!current) return;
    const nextStatus = current.status === 'done' ? 'todo' : 'done';

    void runOptimistic(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: nextStatus,
                completedAt: nextStatus === 'done' ? new Date().toISOString() : null,
              }
            : t
        ),
      }),
      () => updateTaskApi(taskId, { status: nextStatus })
    );

    if (nextStatus === 'done') {
      setToastNotice({
        message: `Completed "${current.title}".`,
        undoAction: () => {
          setToastNotice(null);
          void runOptimistic(
            (prev) => ({
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === taskId ? { ...t, status: current.status, completedAt: null } : t
              ),
            }),
            () => updateTaskApi(taskId, { status: current.status })
          );
        },
      });
    }
  };

  const handleMoveQuadrant = (taskId: string, quadrant: Quadrant) => {
    const meta = QUADRANT_META[quadrant];
    void runOptimistic(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? { ...t, quadrant, urgent: meta.urgent, important: meta.important, autoUrgent: false }
            : t
        ),
      }),
      () => moveTaskQuadrantApi(taskId, quadrant)
    );
  };

  const handleDeleteTask = (taskId: string) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }),
      () => deleteTaskApi(taskId)
    );
  };

  const handleLogFocusSession = (
    taskId: string,
    startedAt: string,
    endedAt: string,
    distractedCount = 0
  ) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        timeLogs: [
          ...prev.timeLogs,
          {
            id: `tl-${Date.now()}`,
            taskId,
            userId: prev.profile.id,
            startedAt,
            endedAt,
            distractedCount,
          },
        ],
      }),
      () => logTimeSessionApi(taskId, startedAt, endedAt, distractedCount)
    );
  };

  const activeTimerTaskFromQuery: Task | null =
    workspaceQuery.data?.tasks.find((t) => t.id === activeTimerTaskId) ?? null;

  const timerController = usePomodoroController({
    profile: workspaceQuery.data?.profile ?? null,
    tasks: workspaceQuery.data?.tasks ?? [],
    timeLogs: workspaceQuery.data?.timeLogs ?? [],
    activeTimerTask: activeTimerTaskFromQuery,
    onSelectTask: (task) => setActiveTimerTaskId(task?.id ?? null),
    onUpdateSettings: (updates) => {
      void runOptimistic(
        (prev) => ({ ...prev, profile: { ...prev.profile, ...updates } }),
        () => updateSettingsApi(updates)
      );
    },
    onLogFocusSession: handleLogFocusSession,
  });

  const handleToggleTop3 = (taskId: string) => {
    const currentIds = workspaceQuery.data?.profile.top3TaskIds ?? [];
    const nextIds = currentIds.includes(taskId)
      ? currentIds.filter((id) => id !== taskId)
      : [...currentIds.slice(-2), taskId];
    void runOptimistic(
      (prev) => ({ ...prev, profile: { ...prev.profile, top3TaskIds: nextIds } }),
      () => updateSettingsApi({ top3TaskIds: nextIds })
    );
  };

  const handleAssignSlot = (taskId: string, plannedStart: string | null) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, plannedStart } : t)),
      }),
      () => updateTaskApi(taskId, { plannedStart })
    );
  };

  const handleUpdateEstimate = (taskId: string, estimateMin: number) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, estimateMin } : t)),
      }),
      () => updateTaskApi(taskId, { estimateMin })
    );
  };

  const handleSaveSleepLog = (date: string, bedtime: string, hours: number) => {
    void runOptimistic(
      (prev) => {
        const existing = prev.sleepLogs.find((s) => s.date === date);
        return {
          ...prev,
          sleepLogs: existing
            ? prev.sleepLogs.map((s) => (s.id === existing.id ? { ...s, bedtime, hours } : s))
            : [
                ...prev.sleepLogs,
                { id: `sl-${Date.now()}`, userId: prev.profile.id, date, bedtime, hours },
              ],
        };
      },
      () => upsertSleepLogApi(date, bedtime, hours)
    );
  };

  const handleCreateGoal = (title: string, category: GoalCategory, weeklyTargetHours: number) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        goals: [
          ...prev.goals,
          {
            id: `goal-${Date.now()}`,
            userId: prev.profile.id,
            title,
            category,
            weeklyTargetHours,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
      () => createGoalApi(title, category, weeklyTargetHours)
    );
  };

  const handleDeleteGoal = (goalId: string) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== goalId),
        tasks: prev.tasks.map((t) => (t.goalId === goalId ? { ...t, goalId: null } : t)),
      }),
      () => deleteGoalApi(goalId)
    );
  };

  const handleIncrementHabit = (habitId: string) => {
    const todayKey = toDateKey(new Date());
    const data = workspaceQuery.data;
    if (!data) return;
    const habit = data.habits.find((h) => h.id === habitId);
    if (!habit) return;
    const existing = data.habitLogs.find((l) => l.habitId === habitId && l.date === todayKey);
    const nextVal = Math.min(habit.targetPerDay, (existing?.value ?? 0) + 1);

    void runOptimistic(
      (prev) => ({
        ...prev,
        habitLogs: existing
          ? prev.habitLogs.map((l) => (l.id === existing.id ? { ...l, value: nextVal } : l))
          : [
              ...prev.habitLogs,
              { id: `hl-${Date.now()}`, habitId, userId: prev.profile.id, date: todayKey, value: nextVal },
            ],
      }),
      () => logHabitApi(habitId, todayKey, nextVal)
    );
  };

  const handleResetHabitToday = (habitId: string) => {
    const todayKey = toDateKey(new Date());
    void runOptimistic(
      (prev) => ({
        ...prev,
        habitLogs: prev.habitLogs.map((l) =>
          l.habitId === habitId && l.date === todayKey ? { ...l, value: 0 } : l
        ),
      }),
      () => logHabitApi(habitId, todayKey, 0)
    );
  };

  const handleCycleHabitLogDate = (habitId: string, dateKey: string) => {
    const data = workspaceQuery.data;
    if (!data) return;
    const habit = data.habits.find((h) => h.id === habitId);
    if (!habit) return;
    const existing = data.habitLogs.find((l) => l.habitId === habitId && l.date === dateKey);
    const nextVal = existing && existing.value >= habit.targetPerDay ? 0 : (existing?.value ?? 0) + 1;

    void runOptimistic(
      (prev) => ({
        ...prev,
        habitLogs: existing
          ? prev.habitLogs.map((l) => (l.id === existing.id ? { ...l, value: nextVal } : l))
          : [
              ...prev.habitLogs,
              { id: `hl-${Date.now()}`, habitId, userId: prev.profile.id, date: dateKey, value: nextVal },
            ],
      }),
      () => logHabitApi(habitId, dateKey, nextVal)
    );
  };

  const handleCreateHabit = (name: string, targetPerDay: number) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        habits: [
          ...prev.habits,
          {
            id: `hab-${Date.now()}`,
            userId: prev.profile.id,
            name,
            targetPerDay,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
      () => createHabitApi(name, targetPerDay)
    );
  };

  const handleDeleteHabit = (habitId: string) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== habitId),
        habitLogs: prev.habitLogs.filter((l) => l.habitId !== habitId),
      }),
      () => deleteHabitApi(habitId)
    );
  };

  const handleSaveReview = async (payload: {
    date: string;
    mood: number;
    energy: number;
    wentWell: string;
    didnt: string;
    fix: string;
    q2WatchTaskId: string | null;
  }) => {
    await runOptimistic(
      (prev) => {
        const existing = prev.reviews.find((r) => r.date === payload.date);
        return {
          ...prev,
          reviews: existing
            ? prev.reviews.map((r) => (r.id === existing.id ? { ...r, ...payload } : r))
            : [
                ...prev.reviews,
                {
                  id: `rev-${Date.now()}`,
                  userId: prev.profile.id,
                  createdAt: new Date().toISOString(),
                  ...payload,
                },
              ],
        };
      },
      async () => {
        const res = await upsertReviewApi(payload);
        const carried = res.tasks.filter((t) => t.status === 'carried').length;
        setToastNotice({
          message:
            carried > 0
              ? `Night review saved. ${carried} unfinished task${carried > 1 ? 's' : ''} rolled forward as a fresh start.`
              : 'Night review saved cleanly (+15 Daily Score).',
        });
      }
    );
  };

  const handleLogout = async (allDevices = false) => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut({ scope: allDevices ? 'global' : 'local' }).catch(() => undefined);
    }
    if (allDevices) {
      await logoutAllSessionsApi();
    } else {
      await logoutSession();
    }
    await clearOfflineMutations();
    setPendingSyncCount(0);
    setIsAuthenticated(false);
    queryClient.clear();
    navigate('/login');
  };

  const handleAuthComplete = async () => {
    setAuthNotice('');
    setIsAuthenticated(true);
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        setAuthToken(data.session.access_token);
      }
    }
    await queryClient.invalidateQueries({ queryKey: ['workspace'] });
  };

  if (route === null) {
    return <NotFoundPage onNavigate={navigate} />;
  }

  if (route === '/') {
    return (
      <LandingPage
        isAuthenticated={isAuthenticated}
        onNavigate={(target) => {
          if (PROTECTED_ROUTES.includes(target) && !isAuthenticated) {
            setRedirectAfterLogin(target);
            navigate('/login');
            return;
          }
          navigate(target);
        }}
      />
    );
  }

  if (route === '/login') {
    return (
      <LoginPage
        currentEmail={workspaceQuery.data?.profile.email}
        notice={authNotice}
        redirectTo={redirectAfterLogin}
        onAuthComplete={handleAuthComplete}
        onNavigate={navigate}
      />
    );
  }

  if (route === '/signup') {
    return <SignupPage onAuthComplete={handleAuthComplete} onNavigate={navigate} />;
  }

  if (route === '/forgot-password') {
    return <ForgotPasswordPage onNavigate={navigate} />;
  }

  if (route === '/reset-password') {
    return <ResetPasswordPage onAuthComplete={handleAuthComplete} onNavigate={navigate} />;
  }

  if (route === '/auth/callback') {
    return <AuthCallbackPage onAuthComplete={handleAuthComplete} onNavigate={navigate} />;
  }

  if (route === '/privacy') {
    return <PrivacyPage onNavigate={navigate} />;
  }

  if (route === '/terms') {
    return <TermsPage onNavigate={navigate} />;
  }

  if (!authReady || (PROTECTED_ROUTES.includes(route) && !isAuthenticated)) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center gap-4 p-6">
        <Logo variant="lockup" size="lg" decorative />
        <div className="h-2 w-28 rounded-full bg-[var(--border-hairline)] animate-pulse" />
      </div>
    );
  }

  const ws = workspaceQuery.data;
  const storeState: RewindStoreState | null = ws
    ? {
        profile: ws.profile,
        authenticated: isAuthenticated,
        tasks: ws.tasks,
        habits: ws.habits,
        habitLogs: ws.habitLogs,
        sleepLogs: ws.sleepLogs ?? [],
        goals: ws.goals ?? [],
        timeLogs: ws.timeLogs,
        reviews: ws.reviews,
        lastCarryOverDate: toDateKey(new Date()),
        pendingSyncCount,
        cachedWeeklyInsight: ws.cachedWeeklyInsight,
      }
    : null;

  const activeTimerTask: Task | null =
    storeState?.tasks.find((t) => t.id === activeTimerTaskId) ?? null;

  const loadingSkeleton = (
    <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 space-y-3 animate-pulse">
      <div className="h-6 w-48 rounded bg-[var(--bg-subtle)]" />
      <div className="h-24 w-full rounded-xl bg-[var(--bg-subtle)]" />
    </div>
  );

  const showOnboarding =
    Boolean(storeState) &&
    (route === '/welcome' || forceOnboarding || storeState?.profile.onboardingCompleted === false);

  return (
    <AppShell
      route={route}
      theme={storeState?.profile.theme ?? 'light'}
      searchQuery={searchQuery}
      isOnline={isOnline}
      pendingSyncCount={pendingSyncCount}
      onNavigate={navigate}
      onSearchChange={setSearchQuery}
      onToggleTheme={() => {
        if (!storeState) return;
        const nextTheme = storeState.profile.theme === 'dark' ? 'light' : 'dark';
        void runOptimistic(
          (prev) => ({ ...prev, profile: { ...prev.profile, theme: nextTheme } }),
          () => updateSettingsApi({ theme: nextTheme })
        );
      }}
      onOpenQuickAdd={() => {
        setQuickAddQuadrant('Q2');
        setQuickAddOpen(true);
      }}
      onCreateTasks={(items) => void createTasksMutation.mutateAsync(items)}
      onOpenFeedback={() => setFeedbackOpen(true)}
    >
      {toastNotice && (
        <div className="mb-4 rounded-xl bg-[var(--success-bg)] border border-emerald-300/60 dark:border-emerald-800/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--success-ink)]">
          <span className="min-w-0 break-words">{toastNotice.message}</span>
          <div className="flex items-center gap-2 shrink-0">
            {toastNotice.undoAction && (
              <button
                type="button"
                onClick={toastNotice.undoAction}
                className="min-h-[44px] px-2 underline font-bold"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setToastNotice(null)}
              className="min-h-[44px] px-2 opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {mutationBannerError && (
        <div className="mb-4 rounded-xl bg-[var(--q1-bg)] border border-[var(--q1-border)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--q1-ink)]">
          <span className="min-w-0 break-words">{mutationBannerError}</span>
          <button
            type="button"
            onClick={() => setMutationBannerError('')}
            className="min-h-[44px] px-2 font-bold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {workspaceQuery.isLoading || !storeState ? (
        workspaceQuery.isError ? (
          <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--q1-ink)]">
              {(workspaceQuery.error as Error)?.message || 'Unable to load workspace.'}
            </p>
            <button
              type="button"
              onClick={() => void workspaceQuery.refetch()}
              className="px-4 py-2 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold min-h-[40px]"
            >
              Retry
            </button>
          </div>
        ) : (
          loadingSkeleton
        )
      ) : (
        <>
          {(route === '/today' || route === '/welcome') && (
            <TodayPage
              state={storeState}
              searchQuery={searchQuery}
              activeTimerTask={activeTimerTask}
              timerController={timerController}
              onToggleTaskDone={handleToggleTaskDone}
              onMoveQuadrant={handleMoveQuadrant}
              onDeleteTask={handleDeleteTask}
              onToggleTop3={handleToggleTop3}
              onStartFocus={(task) => setActiveTimerTaskId(task.id)}
              onClearFocus={() => setActiveTimerTaskId(null)}
              onIncrementHabit={handleIncrementHabit}
              onResetHabitToday={handleResetHabitToday}
              onOpenQuickAdd={(q = 'Q2') => {
                setQuickAddQuadrant(q);
                setQuickAddOpen(true);
              }}
              onNavigate={navigate}
            />
          )}

          <Suspense fallback={loadingSkeleton}>
            {route === '/matrix' && (
              <MatrixPage
                state={storeState}
                searchQuery={searchQuery}
                activeTimerTask={activeTimerTask}
                onToggleTaskDone={handleToggleTaskDone}
                onMoveQuadrant={handleMoveQuadrant}
                onDeleteTask={handleDeleteTask}
                onStartFocus={(task) => setActiveTimerTaskId(task.id)}
                onOpenQuickAdd={(q) => {
                  setQuickAddQuadrant(q);
                  setQuickAddOpen(true);
                }}
              />
            )}

            {route === '/plan' && (
              <PlanPage
                state={storeState}
                onAssignSlot={handleAssignSlot}
                onUpdateEstimate={handleUpdateEstimate}
                onUpdateAvailableHours={(hours) => {
                  void runOptimistic(
                    (prev) => ({
                      ...prev,
                      profile: { ...prev.profile, dailyAvailableHours: hours },
                    }),
                    () => updateSettingsApi({ dailyAvailableHours: hours })
                  );
                }}
                onNavigate={navigate}
              />
            )}

            {route === '/focus' && (
              <FocusPage
                state={storeState}
                timerController={timerController}
              />
            )}

            {route === '/review' && (
              <ReviewPage
                state={storeState}
                onSaveReview={handleSaveReview}
                onNavigate={navigate}
              />
            )}

            {route === '/week' && (
              <WeekPage
                state={storeState}
                onCacheWeeklyInsight={(weekStart, insightText) => {
                  queryClient.setQueryData<WorkspacePayload>(['workspace'], (prev) =>
                    prev ? { ...prev, cachedWeeklyInsight: { weekStart, insightText } } : prev
                  );
                }}
              />
            )}

            {route === '/habits' && (
              <HabitsPage
                state={storeState}
                onIncrementHabit={handleIncrementHabit}
                onResetHabitToday={handleResetHabitToday}
                onCycleHabitLogDate={handleCycleHabitLogDate}
                onCreateHabit={handleCreateHabit}
                onDeleteHabit={handleDeleteHabit}
                onSaveSleepLog={handleSaveSleepLog}
                onNavigate={navigate}
              />
            )}

            {route === '/insights' && (
              <InsightsPage state={storeState} onNavigate={navigate} />
            )}

            {route === '/goals' && (
              <GoalsPage
                state={storeState}
                onCreateGoal={handleCreateGoal}
                onDeleteGoal={handleDeleteGoal}
                onCreateLinkedQ2Task={(goalId, title) => {
                  void createTasksMutation.mutateAsync([
                    {
                      title,
                      notes: '',
                      urgent: false,
                      important: true,
                      dueAt: null,
                      estimateMin: 30,
                      goalId,
                    },
                  ]);
                }}
              />
            )}

            {route === '/settings' && (
              <SettingsPage
                state={storeState}
                onUpdateProfile={(updates) => {
                  void runOptimistic(
                    (prev) => ({ ...prev, profile: { ...prev.profile, ...updates } }),
                    () => updateSettingsApi(updates)
                  );
                }}
                onDeleteAllData={async (confirmation) => {
                  const supabase = getSupabaseBrowserClient();
                  const userEmail = storeState.profile.email;
                  if (supabase && userEmail) {
                    const emailMatches =
                      confirmation.trim().toLowerCase() === userEmail.toLowerCase();
                    if (!emailMatches) {
                      const { error } = await supabase.auth.signInWithPassword({
                        email: userEmail,
                        password: confirmation,
                      });
                      if (error) {
                        throw new Error('Confirmation did not match your email or current password.');
                      }
                    }
                  }
                  await deleteAccountApi(confirmation);
                  await handleLogout(false);
                }}
                onLogout={() => void handleLogout(false)}
                onLogoutAll={() => void handleLogout(true)}
                onEmailUpdated={(email) => {
                  queryClient.setQueryData<WorkspacePayload>(['workspace'], (prev) =>
                    prev ? { ...prev, profile: { ...prev.profile, email } } : prev
                  );
                }}
                onNavigate={navigate}
              />
            )}

            {route === '/help' && (
              <HelpPage
                onNavigate={navigate}
                onOpenFeedback={() => setFeedbackOpen(true)}
              />
            )}

            {route === '/changelog' && <ChangelogPage onNavigate={navigate} />}
          </Suspense>

          <QuickAddModal
            isOpen={quickAddOpen}
            initialQuadrant={quickAddQuadrant}
            onClose={() => setQuickAddOpen(false)}
            onCreateTasks={(items) => void createTasksMutation.mutateAsync(items)}
          />

          <FeedbackModal
            isOpen={feedbackOpen}
            currentRoute={route}
            onClose={() => setFeedbackOpen(false)}
          />

          <OnboardingModal
            isOpen={showOnboarding}
            initialGoal={storeState.profile.primaryGoal}
            initialReminderTime={storeState.profile.reviewReminderTime}
            onSkip={() => {
              setForceOnboarding(false);
              void runOptimistic(
                (prev) => ({
                  ...prev,
                  profile: { ...prev.profile, onboardingCompleted: true },
                }),
                () => updateSettingsApi({ onboardingCompleted: true })
              );
              if (route === '/welcome') navigate('/today');
            }}
            onComplete={async ({
              goal,
              tasks,
              reviewReminderTime,
              analyticsConsent,
              clearSampleFirst,
            }) => {
              if (clearSampleFirst) {
                const cleared = await clearSampleWorkspaceApi();
                queryClient.setQueryData(['workspace'], cleared);
              }
              if (tasks.length > 0) {
                await createTasksMutation.mutateAsync(
                  tasks.map((t) => ({
                    title: t.title,
                    notes: '',
                    urgent: t.urgent,
                    important: t.important,
                    dueAt: null,
                    estimateMin: t.estimateMin,
                  }))
                );
              }
              await updateSettingsApi({
                primaryGoal: goal,
                reviewReminderTime,
                analyticsConsent,
                onboardingCompleted: true,
              });
              setForceOnboarding(false);
              await queryClient.invalidateQueries({ queryKey: ['workspace'] });
              navigate('/today');
            }}
          />
        </>
      )}
    </AppShell>
  );
}
