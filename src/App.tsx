import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { Logo } from './components/Logo';
import { usePomodoroController } from './hooks/usePomodoroController';
import {
  ApiError,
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
  importLocalWorkspaceApi,
  logHabitApi,
  logTimeSessionApi,
  logoutAllSessionsApi,
  logoutSession,
  moveTaskQuadrantApi,
  RepeatConfigInput,
  setActiveUserId,
  setAuthToken,
  setSessionExpiredHandler,
  updateHabitApi,
  updateSettingsApi,
  updateTaskApi,
  updateTaskRepeatApi,
  upsertReviewApi,
  WorkspacePayload,
} from './lib/apiClient';
import {
  clearLegacyLocalBundle,
  clearOfflineMutations,
  LegacyLocalBundle,
  listOfflineMutations,
  readLegacyLocalBundle,
} from './lib/offlineQueue';
import { clearUserTimerStorage } from './lib/timerEngine';
import {
  computeQuadrant,
  getDatePartsInTimezone,
  isRepeatDueOnDate,
  QUADRANT_META,
  toDateKey,
} from './lib/rewindLogic';
import { getSupabaseBrowserClient } from './lib/supabaseClient';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import {
  GoalCategory,
  Quadrant,
  RewindStoreState,
  RoutePath,
  RoutePathSchema,
  Task,
  TaskScope,
} from './types/rewind';

// Code-split secondary workspace routes for fast LCP
const AppShell = lazy(() =>
  import('./components/AppShell').then((m) => ({ default: m.AppShell }))
);
const TodayPage = lazy(() =>
  import('./pages/TodayPage').then((m) => ({ default: m.TodayPage }))
);
const MatrixPage = lazy(() => import('./pages/MatrixPage').then((m) => ({ default: m.MatrixPage })));
const PlanPage = lazy(() => import('./pages/PlanPage').then((m) => ({ default: m.PlanPage })));
const FocusPage = lazy(() => import('./pages/FocusPage').then((m) => ({ default: m.FocusPage })));
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const WeekPage = lazy(() => import('./pages/WeekPage').then((m) => ({ default: m.WeekPage })));
const GoalsPage = lazy(() => import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage })));
const SyllabusPage = lazy(() => import('./pages/SyllabusPage').then((m) => ({ default: m.SyllabusPage })));
const GroupsPage = lazy(() => import('./pages/GroupsPage').then((m) => ({ default: m.GroupsPage })));
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const HelpPage = lazy(() => import('./pages/HelpPage').then((m) => ({ default: m.HelpPage })));
const ChangelogPage = lazy(() =>
  import('./pages/ChangelogPage').then((m) => ({ default: m.ChangelogPage }))
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.SignupPage })));
const ForgotPasswordPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const AuthCallbackPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.AuthCallbackPage }))
);
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/TermsPage').then((m) => ({ default: m.TermsPage })));
const LazyQuickAddModal = lazy(() =>
  import('./components/QuickAddModal').then((m) => ({ default: m.QuickAddModal }))
);
const LazyEditTaskModal = lazy(() =>
  import('./components/EditTaskModal').then((m) => ({ default: m.EditTaskModal }))
);
const LazyFeedbackModal = lazy(() =>
  import('./components/FeedbackModal').then((m) => ({ default: m.FeedbackModal }))
);
const LazyOnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);
const LazyLocalMigrationModal = lazy(() =>
  import('./components/LocalMigrationModal').then((m) => ({ default: m.LocalMigrationModal }))
);

const routeLoadingFallback = (
  <div
    className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center gap-4 p-6"
    role="status"
    aria-live="polite"
  >
    <Logo variant="lockup" size="lg" decorative />
    <div className="h-2 w-28 rounded-full bg-[var(--border-hairline)] animate-pulse" />
    <span className="sr-only">Loading page</span>
  </div>
);

const modalLoadingFallback = (
  <div
    className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--bg-canvas)]/75 p-4"
    role="status"
    aria-live="polite"
  >
    <div className="bento-panel p-4 text-sm text-[var(--ink-secondary)]">Loading…</div>
  </div>
);

const PROTECTED_ROUTES: RoutePath[] = [
  '/welcome',
  '/today',
  '/matrix',
  '/plan',
  '/focus',
  '/review',
  '/week',
  '/goals',
  '/syllabus',
  '/groups',
  '/settings',
  '/help',
  '/changelog',
];

const LEGACY_REDIRECTS: Record<string, RoutePath> = {
  '/habits': '/today',
  '/insights': '/today',
};

function parseRoute(pathname: string): RoutePath | null {
  if (pathname in LEGACY_REDIRECTS) {
    return LEGACY_REDIRECTS[pathname];
  }
  if (/^\/join\/[A-Za-z0-9]{4,32}$/i.test(pathname)) {
    return '/groups';
  }
  const result = RoutePathSchema.safeParse(pathname);
  return result.success ? result.data : null;
}

function extractJoinCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = /^\/join\/([A-Za-z0-9]{4,32})$/i.exec(window.location.pathname);
  if (pathMatch?.[1]) return pathMatch[1].toUpperCase();
  const q = new URLSearchParams(window.location.search).get('join');
  return q ? q.trim().toUpperCase() : null;
}

function newClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function purgeBrowserSessionDrafts() {
  if (typeof window === 'undefined') return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith('rewind_')) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage restrictions
  }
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
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() => extractJoinCodeFromUrl());
  const [redirectAfterLogin, setRedirectAfterLogin] = useState<RoutePath>('/today');
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(true);
  const authUserIdRef = useRef<string | null>(null);
  authUserIdRef.current = authUserId;

  const [authNotice, setAuthNotice] = useState('');
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncStatus, setSyncStatus] = useState<'offline' | 'syncing' | 'synced'>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced'
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [pendingMigration, setPendingMigration] = useState<LegacyLocalBundle | null>(null);
  const [importingLocal, setImportingLocal] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddQuadrant, setQuickAddQuadrant] = useState<Quadrant>('Q2');
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [forceOnboarding, setForceOnboarding] = useState(false);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(null);
  const [mutationBannerError, setMutationBannerError] = useState('');
  const [toastNotice, setToastNotice] = useState<{
    message: string;
    undoAction?: () => void;
  } | null>(null);

  const navigate = useCallback((nextRoute: RoutePath) => {
    const resolved = LEGACY_REDIRECTS[nextRoute] ?? nextRoute;
    if (window.location.pathname !== resolved) {
      window.history.pushState({}, '', resolved);
    }
    setRoute(resolved);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearClientUserState = useCallback(
    async (prevUserId?: string | null) => {
      setAuthToken(null);
      setActiveUserId(null);
      clearUserTimerStorage(prevUserId ?? undefined);
      purgeBrowserSessionDrafts();
      await clearOfflineMutations(prevUserId ?? undefined);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.controller?.postMessage({ type: 'REWIND_PURGE_CACHE' });
      }
      document.title = 'Rewind — Stop firefighting. Start planning.';
      queryClient.clear();
      setActiveTimerTaskId(null);
      setEditingTask(null);
      setToastNotice(null);
      setMutationBannerError('');
      setPendingSyncCount(0);
      setPendingMigration(null);
    },
    [queryClient]
  );

  // Bootstrap auth session cleanly (Supabase Auth if configured, else server session)
  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();

    setSessionExpiredHandler(() => {
      void clearClientUserState(authUserIdRef.current);
      setAuthUserId(null);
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
          setActiveUserId(userData.user.id);
          setAuthUserId(userData.user.id);
          setEmailVerified(Boolean(userData.user.email_confirmed_at));
          setIsAuthenticated(true);
        } else {
          setAuthToken(null);
          setActiveUserId(null);
          setAuthUserId(null);
          setEmailVerified(true);
          setIsAuthenticated(false);
        }
        setAuthReady(true);
        return;
      }

      if (active) {
        const me = await fetchCurrentSessionApi();
        if (active && me?.user) {
          setActiveUserId(me.user.userId);
          setAuthUserId(me.user.userId);
          setIsAuthenticated(true);
        } else if (active) {
          setAuthUserId(null);
          setActiveUserId(null);
          setIsAuthenticated(Boolean(getAuthToken()));
        }
        if (active) {
          setAuthReady(true);
        }
      }
    }

    void initAuth();

    const sub = supabase?.auth.onAuthStateChange((event, session) => {
      if (session?.access_token && session.user?.id) {
        const nextUid = session.user.id;
        if (authUserIdRef.current && authUserIdRef.current !== nextUid) {
          void clearClientUserState(authUserIdRef.current);
        }
        setAuthToken(session.access_token);
        setActiveUserId(nextUid);
        setAuthUserId(nextUid);
        setEmailVerified(Boolean(session.user.email_confirmed_at));
        setIsAuthenticated(true);
        void queryClient.invalidateQueries({ queryKey: ['workspace', nextUid] });
        if (event === 'PASSWORD_RECOVERY') {
          navigate('/reset-password');
        }
      } else {
        void clearClientUserState(authUserIdRef.current);
        setAuthUserId(null);
        setIsAuthenticated(false);
      }
    });

    return () => {
      active = false;
      sub?.data.subscription.unsubscribe();
      setSessionExpiredHandler(null);
    };
  }, [clearClientUserState, navigate, queryClient]);

  // Listen to browser history navigation
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname in LEGACY_REDIRECTS) {
        const dest = LEGACY_REDIRECTS[window.location.pathname];
        window.history.replaceState({}, '', dest);
        setRoute(dest);
        return;
      }
      setRoute(parseRoute(window.location.pathname));
    };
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
    if (isAuthenticated && window.location.pathname in LEGACY_REDIRECTS) {
      window.history.replaceState({}, '', LEGACY_REDIRECTS[window.location.pathname]);
    }
    if ((route === '/login' || route === '/signup') && isAuthenticated) {
      const target =
        redirectAfterLogin && redirectAfterLogin !== '/login' && redirectAfterLogin !== '/signup'
          ? redirectAfterLogin
          : '/today';
      navigate(target);
    }
  }, [authReady, route, isAuthenticated, redirectAfterLogin]);

  const workspaceKey = ['workspace', authUserId] as const;

  // TanStack Query: fetch full workspace state from backend scoped strictly per authenticated user
  const workspaceQuery = useQuery<WorkspacePayload>({
    queryKey: workspaceKey,
    queryFn: async () => {
      const ws = await fetchWorkspace();
      if (ws.profile?.id) {
        setActiveUserId(ws.profile.id);
      }
      return ws;
    },
    enabled: authReady && isAuthenticated,
    staleTime: 30_000,
  });

  // One-time confirmed migration check for pre-account legacy localStorage timer state
  useEffect(() => {
    if (!authReady || !isAuthenticated || !workspaceQuery.data?.profile.id) return;
    const legacy = readLegacyLocalBundle();
    if (legacy) {
      setPendingMigration(legacy);
    }
  }, [authReady, isAuthenticated, workspaceQuery.data?.profile.id]);

  // Supabase Realtime subscription across user tables + visibility focus sync
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const userId = workspaceQuery.data?.profile.id;
    if (!userId || !isAuthenticated) return;

    const refreshWorkspace = () => {
      void queryClient.invalidateQueries({ queryKey: ['workspace', authUserIdRef.current] });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        refreshWorkspace();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!supabase) {
      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }

    const refreshSyllabus = () => {
      void queryClient.invalidateQueries({ queryKey: ['syllabus', authUserIdRef.current] });
    };
    const refreshGroups = () => {
      void queryClient.invalidateQueries({ queryKey: ['groups', authUserIdRef.current] });
    };

    const userOwnedTables = [
      'tasks',
      'task_repeats',
      'habits',
      'habit_logs',
      'sleep_logs',
      'goals',
      'time_logs',
      'reviews',
      'weekly_reports',
    ];

    let channel = supabase.channel(`rewind-sync-${userId}`);
    for (const table of userOwnedTables) {
      channel = channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `user_id=eq.${userId}`,
        },
        refreshWorkspace
      );
    }
    for (const table of ['syllabus_subjects', 'syllabus_units', 'syllabus_topics']) {
      channel = channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `user_id=eq.${userId}`,
        },
        refreshSyllabus
      );
    }
    for (const table of ['study_groups', 'study_group_members']) {
      channel = channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
        },
        refreshGroups
      );
    }
    channel = channel
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${userId}`,
        },
        refreshWorkspace
      )
      .subscribe();

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void supabase.removeChannel(channel);
    };
  }, [workspaceQuery.data?.profile.id, isAuthenticated, queryClient]);

  // Online/offline detection & user-scoped IndexedDB queue flush on reconnect
  useEffect(() => {
    const currentUid = workspaceQuery.data?.profile.id ?? authUserId;
    const refreshQueueCount = async () => {
      if (!currentUid) {
        setPendingSyncCount(0);
        return;
      }
      const items = await listOfflineMutations(currentUid);
      setPendingSyncCount(items.length);
    };
    void refreshQueueCount();

    const onOnline = async () => {
      setIsOnline(true);
      setSyncStatus('syncing');
      await flushOfflineMutations(currentUid);
      await refreshQueueCount();
      await queryClient.invalidateQueries({ queryKey: ['workspace', authUserIdRef.current] });
      setSyncStatus('synced');
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [queryClient, authUserId, workspaceQuery.data?.profile.id]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const theme = workspaceQuery.data?.profile.theme ?? 'light';
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [workspaceQuery.data?.profile.theme]);

  // Desktop keyboard shortcut: press E to edit the focused or active task
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'e' && event.key !== 'E') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (quickAddOpen || editingTask || feedbackOpen) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      const tasks = workspaceQuery.data?.tasks ?? [];
      if (tasks.length === 0) return;

      const focusedCard = target?.closest?.('[data-task-id]') as HTMLElement | null;
      const focusedId = focusedCard?.getAttribute('data-task-id');
      const taskToEdit =
        (focusedId ? tasks.find((t) => t.id === focusedId) : null) ??
        (activeTimerTaskId ? tasks.find((t) => t.id === activeTimerTaskId) : null) ??
        tasks.find((t) => t.status === 'todo' || t.status === 'carried') ??
        tasks[0];

      if (taskToEdit) {
        event.preventDefault();
        setEditingTask(taskToEdit);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickAddOpen, editingTask, feedbackOpen, workspaceQuery.data?.tasks, activeTimerTaskId]);

  // Helper for optimistic workspace updates with rollback on error
  const runOptimistic = async <T,>(
    updater: (prev: WorkspacePayload) => WorkspacePayload,
    action: () => Promise<T>
  ) => {
    const key = ['workspace', authUserIdRef.current] as const;
    setMutationBannerError('');
    await queryClient.cancelQueries({ queryKey: key });
    const previous = queryClient.getQueryData<WorkspacePayload>(key);
    if (previous) {
      queryClient.setQueryData<WorkspacePayload>(key, updater(previous));
    }

    if (typeof navigator === 'undefined' || navigator.onLine) {
      setSyncStatus('syncing');
    }

    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: key });
      setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced');
    } catch (err) {
      const isStale =
        err instanceof ApiError && (err.code === 'STALE_EDIT' || err.status === 409);
      const msg = isStale
        ? 'Updated on another device.'
        : err instanceof Error
          ? err.message
          : 'Could not sync. Try again.';
      if (msg === 'OFFLINE_QUEUED') {
        const items = await listOfflineMutations(workspaceQuery.data?.profile.id ?? authUserIdRef.current);
        setPendingSyncCount(items.length);
        setSyncStatus('offline');
        return;
      }
      if (previous) {
        queryClient.setQueryData<WorkspacePayload>(key, previous);
      }
      if (isStale) {
        await queryClient.invalidateQueries({ queryKey: key });
      }
      setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced');
      setMutationBannerError(msg);
    }
  };

  // Mutations (client-generated UUIDs keep offline retries idempotent)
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
        repeat?: RepeatConfigInput | null;
      }[]
    ) => {
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const tz = workspaceQuery.data?.profile.timezone;
      const todayParts = getDatePartsInTimezone(nowDate, tz);
      const tasksWithIds = items.map((item) => ({
        ...item,
        id: newClientUuid(),
        createdAt: nowIso,
      }));
      const visibleToday = tasksWithIds.filter((it) => {
        if (!it.repeat) return true;
        return isRepeatDueOnDate(
          {
            frequency: it.repeat.frequency,
            daysOfWeek: it.repeat.daysOfWeek ?? [],
            startDate: it.repeat.startDate || todayParts.dateKey,
            endDate: it.repeat.endDate ?? null,
            paused: false,
          },
          todayParts.dateKey,
          todayParts.dayOfWeek
        );
      });

      await runOptimistic(
        (prev) => ({
          ...prev,
          tasks: [
            ...visibleToday.map((it) => ({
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
              updatedAt: it.createdAt,
              goalId: it.goalId ?? null,
              repeatId: null,
              occurrenceDate: it.repeat ? todayParts.dateKey : null,
            })),
            ...prev.tasks,
          ],
        }),
        async () => {
          for (const item of tasksWithIds) {
            await createTaskApi(item);
          }
          if (visibleToday.length === 0 && tasksWithIds.length > 0) {
            setToastNotice({ message: 'Repeat scheduled' });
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
        message: 'Task done',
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

  const handleDeleteTask = (taskId: string, scope: TaskScope = 'one') => {
    const existing = workspaceQuery.data?.tasks.find((t) => t.id === taskId);
    void runOptimistic(
      (prev) => ({
        ...prev,
        tasks:
          scope === 'all' && existing?.repeatId
            ? prev.tasks.filter(
                (t) =>
                  t.id !== taskId &&
                  !(t.repeatId === existing.repeatId && t.status !== 'done')
              )
            : prev.tasks.filter((t) => t.id !== taskId),
        taskRepeats:
          existing?.repeatId && (scope === 'future' || scope === 'all')
            ? (prev.taskRepeats ?? []).filter((r) => r.id !== existing.repeatId)
            : (prev.taskRepeats ?? []),
      }),
      () => deleteTaskApi(taskId, scope)
    );

    if (existing && (!existing.repeatId || scope === 'one')) {
      setToastNotice({
        message: 'Task deleted',
        undoAction: () => {
          setToastNotice(null);
          void runOptimistic(
            (prev) => ({
              ...prev,
              tasks: [existing, ...prev.tasks.filter((t) => t.id !== existing.id)],
            }),
            () =>
              createTaskApi({
                id: existing.id,
                title: existing.title,
                notes: existing.notes,
                urgent: existing.urgent,
                important: existing.important,
                dueAt: existing.dueAt,
                estimateMin: existing.estimateMin,
                goalId: existing.goalId ?? null,
              })
          );
        },
      });
    } else {
      setToastNotice({ message: 'Task deleted' });
    }
  };

  const handleSaveEditedTask = (
    task: Task,
    updates: {
      title: string;
      notes: string;
      urgent: boolean;
      important: boolean;
      dueAt: string | null;
      estimateMin: number;
      expectedUpdatedAt?: string;
      scope: TaskScope;
      repeat?: RepeatConfigInput | null;
    }
  ) => {
    const nowIso = new Date().toISOString();
    void runOptimistic(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          const isTarget =
            t.id === task.id ||
            (updates.scope === 'all' &&
              Boolean(task.repeatId) &&
              t.repeatId === task.repeatId &&
              t.status !== 'done' &&
              t.status !== 'skipped');
          if (!isTarget) return t;
          if (t.status === 'done') {
            return {
              ...t,
              title: updates.title,
              notes: updates.notes,
              updatedAt: nowIso,
            };
          }
          return {
            ...t,
            title: updates.title,
            notes: updates.notes,
            urgent: updates.urgent,
            important: updates.important,
            quadrant: computeQuadrant(updates.urgent, updates.important),
            dueAt: updates.dueAt,
            estimateMin: updates.estimateMin,
            updatedAt: nowIso,
          };
        }),
      }),
      async () => {
        await updateTaskApi(task.id, updates);
        setToastNotice({ message: 'Saved' });
      }
    );
  };

  const handleSkipToday = (taskId: string) => {
    const target = workspaceQuery.data?.tasks.find((t) => t.id === taskId);
    void runOptimistic(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? { ...t, status: 'skipped' as const, updatedAt: new Date().toISOString() }
            : t
        ),
      }),
      () =>
        updateTaskApi(taskId, {
          status: 'skipped',
          expectedUpdatedAt: target?.updatedAt,
          scope: 'one',
        })
    );
    setToastNotice({ message: 'Skipped today' });
  };

  const handleTogglePauseRepeat = (repeatId: string, paused: boolean) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        taskRepeats: (prev.taskRepeats ?? []).map((r) =>
          r.id === repeatId ? { ...r, paused, updatedAt: new Date().toISOString() } : r
        ),
      }),
      async () => {
        await updateTaskRepeatApi(repeatId, { paused });
        setToastNotice({ message: paused ? 'Repeat paused' : 'Repeat resumed' });
      }
    );
  };

  const handleLogFocusSession = (
    taskId: string,
    startedAt: string,
    endedAt: string,
    distractedCount = 0
  ) => {
    const id = newClientUuid();
    void runOptimistic(
      (prev) => ({
        ...prev,
        timeLogs: [
          ...prev.timeLogs,
          {
            id,
            taskId,
            userId: prev.profile.id,
            startedAt,
            endedAt,
            distractedCount,
          },
        ],
      }),
      () => logTimeSessionApi(taskId, startedAt, endedAt, distractedCount, id)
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

  const handleCreateGoal = (title: string, category: GoalCategory, weeklyTargetHours: number) => {
    const id = newClientUuid();
    void runOptimistic(
      (prev) => ({
        ...prev,
        goals: [
          ...prev.goals,
          {
            id,
            userId: prev.profile.id,
            title,
            category,
            weeklyTargetHours,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
      () => createGoalApi(title, category, weeklyTargetHours, id)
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

  const handleCreateHabit = (name: string, targetPerDay: number) => {
    const id = newClientUuid();
    void runOptimistic(
      (prev) => ({
        ...prev,
        habits: [
          ...prev.habits,
          {
            id,
            userId: prev.profile.id,
            name,
            targetPerDay,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
      () => createHabitApi(name, targetPerDay, id)
    );
  };

  const handleUpdateHabit = (habitId: string, name: string, targetPerDay: number) => {
    void runOptimistic(
      (prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === habitId ? { ...h, name, targetPerDay } : h)),
      }),
      () => updateHabitApi(habitId, { name, targetPerDay })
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
              ? `Moved ${carried} to tomorrow`
              : 'Review saved',
        });
      }
    );
  };

  const handleLogout = async (allDevices = false) => {
    const prevUid = workspaceQuery.data?.profile.id ?? authUserIdRef.current;
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut({ scope: allDevices ? 'global' : 'local' }).catch(() => undefined);
    }
    if (allDevices) {
      await logoutAllSessionsApi();
    } else {
      await logoutSession();
    }
    await clearClientUserState(prevUid);
    setAuthUserId(null);
    setIsAuthenticated(false);
    navigate('/login');
  };

  const handleAuthComplete = async () => {
    setAuthNotice('');
    let nextUid: string | null = null;
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        setAuthToken(data.session.access_token);
        nextUid = data.session.user?.id ?? null;
        setEmailVerified(Boolean(data.session.user?.email_confirmed_at));
      }
    } else {
      const me = await fetchCurrentSessionApi();
      nextUid = me?.user?.userId ?? null;
      setEmailVerified(true);
    }

    if (authUserIdRef.current && nextUid && authUserIdRef.current !== nextUid) {
      await clearClientUserState(authUserIdRef.current);
    }
    setActiveUserId(nextUid);
    setAuthUserId(nextUid);
    setIsAuthenticated(true);
    await queryClient.invalidateQueries({ queryKey: ['workspace', nextUid] });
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
      <Suspense fallback={routeLoadingFallback}>
        <LoginPage
          currentEmail={workspaceQuery.data?.profile.email}
          notice={authNotice}
          redirectTo={redirectAfterLogin}
          onAuthComplete={handleAuthComplete}
          onNavigate={navigate}
        />
      </Suspense>
    );
  }

  if (route === '/signup') {
    return (
      <Suspense fallback={routeLoadingFallback}>
        <SignupPage onAuthComplete={handleAuthComplete} onNavigate={navigate} />
      </Suspense>
    );
  }

  if (route === '/forgot-password') {
    return (
      <Suspense fallback={routeLoadingFallback}>
        <ForgotPasswordPage onNavigate={navigate} />
      </Suspense>
    );
  }

  if (route === '/reset-password') {
    return (
      <Suspense fallback={routeLoadingFallback}>
        <ResetPasswordPage onAuthComplete={handleAuthComplete} onNavigate={navigate} />
      </Suspense>
    );
  }

  if (route === '/auth/callback') {
    return (
      <Suspense fallback={routeLoadingFallback}>
        <AuthCallbackPage onAuthComplete={handleAuthComplete} onNavigate={navigate} />
      </Suspense>
    );
  }

  if (route === '/privacy') {
    return (
      <Suspense fallback={routeLoadingFallback}>
        <PrivacyPage onNavigate={navigate} />
      </Suspense>
    );
  }

  if (route === '/terms') {
    return (
      <Suspense fallback={routeLoadingFallback}>
        <TermsPage onNavigate={navigate} />
      </Suspense>
    );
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
        taskRepeats: ws.taskRepeats ?? [],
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
    <div className="bento-panel p-6 space-y-3 animate-pulse">
      <div className="h-6 w-48 rounded-full bg-[var(--bg-subtle)]" />
      <div className="h-24 w-full rounded-[18px] bg-[var(--bg-subtle)]" />
    </div>
  );

  const showOnboarding =
    Boolean(storeState) &&
    (route === '/welcome' || forceOnboarding || storeState?.profile.onboardingCompleted === false);

  return (
    <Suspense fallback={routeLoadingFallback}>
      <AppShell
        route={route}
        theme={storeState?.profile.theme ?? 'light'}
        isOnline={isOnline}
        syncStatus={syncStatus}
        pendingSyncCount={pendingSyncCount}
        userName={storeState?.profile.name}
        activeTaskCount={
          storeState?.tasks.filter((t) => t.status === 'todo' || t.status === 'carried').length ?? 0
        }
        onNavigate={navigate}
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
        onLogout={() => void handleLogout(false)}
      >
      {toastNotice && (
        <div
          role="status"
          className="mb-4 rounded-[18px] bg-[var(--mint-bg)] border border-[var(--mint-border)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--mint-ink)]"
        >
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
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[var(--q1-bg)] border border-[var(--q1-border)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--q1-ink)]"
        >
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
          <div className="bento-panel p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--q1-ink)]">
              {(workspaceQuery.error as Error)?.message || 'Could not load workspace.'}
            </p>
            <button
              type="button"
              onClick={() => void workspaceQuery.refetch()}
              className="px-4 py-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
            >
              Try again
            </button>
          </div>
        ) : (
          loadingSkeleton
        )
      ) : (
        <>
          {(route === '/today' || route === '/welcome') && (
            <Suspense fallback={loadingSkeleton}>
              <TodayPage
                state={storeState}
                activeTimerTask={activeTimerTask}
                timerController={timerController}
                onToggleTaskDone={handleToggleTaskDone}
                onMoveQuadrant={handleMoveQuadrant}
                onDeleteTask={handleDeleteTask}
                onEditTask={setEditingTask}
                onSkipToday={handleSkipToday}
                onToggleTop3={handleToggleTop3}
                onStartFocus={(task) => setActiveTimerTaskId(task.id)}
                onClearFocus={() => setActiveTimerTaskId(null)}
                onIncrementHabit={handleIncrementHabit}
                onResetHabitToday={handleResetHabitToday}
                onCreateHabit={handleCreateHabit}
                onUpdateHabit={handleUpdateHabit}
                onDeleteHabit={handleDeleteHabit}
                onOpenQuickAdd={(q = 'Q2') => {
                  setQuickAddQuadrant(q);
                  setQuickAddOpen(true);
                }}
                onNavigate={navigate}
              />
            </Suspense>
          )}

          <Suspense fallback={loadingSkeleton}>
            {route === '/matrix' && (
              <MatrixPage
                state={storeState}
                activeTimerTask={activeTimerTask}
                onToggleTaskDone={handleToggleTaskDone}
                onMoveQuadrant={handleMoveQuadrant}
                onDeleteTask={handleDeleteTask}
                onEditTask={setEditingTask}
                onSkipToday={handleSkipToday}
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
                onEditTask={setEditingTask}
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
                onEditTask={setEditingTask}
                onCacheWeeklyInsight={(weekStart, insightText) => {
                  queryClient.setQueryData<WorkspacePayload>(['workspace', authUserId], (prev) =>
                    prev ? { ...prev, cachedWeeklyInsight: { weekStart, insightText } } : prev
                  );
                }}
              />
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

            {route === '/syllabus' && (
              <SyllabusPage
                userId={authUserId}
                timezone={storeState.profile.timezone}
                onAddTopicToTasks={async ({ title, notes, quadrant }) => {
                  await createTasksMutation.mutateAsync([
                    {
                      title,
                      notes,
                      urgent: quadrant === 'Q1',
                      important: true,
                      dueAt: null,
                      estimateMin: 30,
                    },
                  ]);
                }}
              />
            )}

            {route === '/groups' && (
              <GroupsPage
                userId={authUserId}
                timezone={storeState.profile.timezone}
                initialJoinCode={pendingJoinCode}
                onConsumeJoinCode={() => setPendingJoinCode(null)}
                onAddTopicToTasks={async ({ title, notes, quadrant }) => {
                  await createTasksMutation.mutateAsync([
                    {
                      title,
                      notes,
                      urgent: quadrant === 'Q1',
                      important: true,
                      dueAt: null,
                      estimateMin: 30,
                    },
                  ]);
                }}
              />
            )}

            {route === '/settings' && (
              <SettingsPage
                state={storeState}
                emailVerified={emailVerified}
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
                  queryClient.setQueryData<WorkspacePayload>(['workspace', authUserId], (prev) =>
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

          <Suspense fallback={modalLoadingFallback}>
            {quickAddOpen && (
              <LazyQuickAddModal
                isOpen={quickAddOpen}
                initialQuadrant={quickAddQuadrant}
                onClose={() => setQuickAddOpen(false)}
                onCreateTasks={(items) => void createTasksMutation.mutateAsync(items)}
              />
            )}

            {editingTask && (
              <LazyEditTaskModal
                task={editingTask}
                repeatRule={
                  editingTask.repeatId
                    ? (storeState.taskRepeats ?? []).find((r) => r.id === editingTask.repeatId) ?? null
                    : null
                }
                timezone={storeState.profile.timezone}
                onClose={() => setEditingTask(null)}
                onSaveTask={handleSaveEditedTask}
                onDeleteTask={(targetTask, scope) => handleDeleteTask(targetTask.id, scope)}
                onSkipToday={handleSkipToday}
                onTogglePauseRepeat={handleTogglePauseRepeat}
              />
            )}

            {feedbackOpen && (
              <LazyFeedbackModal
                isOpen={feedbackOpen}
                currentRoute={route}
                onClose={() => setFeedbackOpen(false)}
                onNotify={(message, tone) => {
                  if (tone === 'error') {
                    setToastNotice(null);
                    setMutationBannerError(message);
                  } else {
                    setMutationBannerError('');
                    setToastNotice({ message });
                  }
                }}
              />
            )}

            {showOnboarding && (
              <LazyOnboardingModal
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
                  if (route === '/welcome') navigate(pendingJoinCode ? '/groups' : '/today');
                }}
                onComplete={async ({
                  goal,
                  tasks,
                  reviewReminderTime,
                  analyticsConsent,
                }) => {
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
                  await queryClient.invalidateQueries({ queryKey: ['workspace', authUserId] });
                  navigate(pendingJoinCode ? '/groups' : '/today');
                }}
              />
            )}

            {pendingMigration && (
              <LazyLocalMigrationModal
                bundle={pendingMigration}
                email={storeState.profile.email}
                importing={importingLocal}
                onDiscard={() => {
                  clearLegacyLocalBundle();
                  setPendingMigration(null);
                }}
                onConfirmImport={async () => {
                  if (!pendingMigration) return;
                  setImportingLocal(true);
                  try {
                    const updated = await importLocalWorkspaceApi({
                      pomodoroSettings: pendingMigration.pomodoroSettings,
                      activeTimerSession: pendingMigration.activeTimerSession,
                    });
                    queryClient.setQueryData(['workspace', authUserId], updated);
                    clearLegacyLocalBundle();
                    setPendingMigration(null);
                    setToastNotice({
                      message: 'Settings imported',
                    });
                  } catch (err) {
                    setMutationBannerError(
                      err instanceof Error ? err.message : 'Could not import. Try again.'
                    );
                  } finally {
                    setImportingLocal(false);
                  }
                }}
              />
            )}
          </Suspense>
        </>
      )}
      </AppShell>
    </Suspense>
  );
}
