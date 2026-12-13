import crypto from 'crypto';
import {
  applyAutoUrgency,
  applyMidnightCarryOver,
  calculateDailyScore,
  calculateForgivingStreak,
  computeQuadrant,
  computeWeeklyReport,
  getDateKeyInTimezone,
  QUADRANT_META,
  toDateKey,
} from '../src/lib/rewindLogic.js';
import {
  Goal,
  GoalCategory,
  Habit,
  HabitLog,
  Quadrant,
  Review,
  SleepLog,
  Task,
  TaskCategory,
  TimeLog,
  TimerSessionSnapshot,
  UserProfile,
} from '../src/types/rewind.js';

export interface FeedbackRecord {
  id: string;
  userId: string;
  category: 'bug' | 'feedback' | 'feature';
  message: string;
  page: string;
  viewport: string;
  createdAt: string;
}

export interface UserWorkspaceRecord {
  profile: UserProfile;
  passwordHash?: string;
  sessionVersion: number;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  sleepLogs: SleepLog[];
  goals: Goal[];
  timeLogs: TimeLog[];
  reviews: Review[];
  lastCarryOverDate: string;
  pushSubscriptions: { endpoint: string; keys: Record<string, string> }[];
  weeklyInsights: Record<string, string>;
}

/**
 * Multi-user server repository enforcing strict per-user row ownership (mirroring Postgres RLS).
 * Every read/write takes `userId` from the verified auth session and scopes all operations to that user.
 */
export class RewindRepository {
  private users = new Map<string, UserWorkspaceRecord>();
  private userIdByEmail = new Map<string, string>();
  private feedbackList: FeedbackRecord[] = [];
  private aiCallsTodayByDate = new Map<string, number>();

  private ensureUser(
    userId: string,
    email?: string,
    name?: string,
    onboardingCompleted = false
  ): UserWorkspaceRecord {
    const existing = this.users.get(userId);
    if (existing) return existing;

    const emptyRecord: UserWorkspaceRecord = {
      profile: {
        id: userId,
        name: name || 'Student Planner',
        email,
        timezone: 'Asia/Kolkata',
        theme: 'light',
        createdAt: new Date().toISOString(),
        pushEnabled: false,
        analyticsConsent: false,
        onboardingCompleted,
        primaryGoal: 'study',
        reviewReminderTime: '21:30',
        dailyAvailableHours: 6,
        quietHoursStart: '22:30',
        quietHoursEnd: '07:00',
        top3TaskIds: [],
        pomodoroFocusMin: 25,
        pomodoroShortBreakMin: 5,
        pomodoroLongBreakMin: 15,
        pomodoroSessionsBeforeLong: 4,
        pomodoroAutoStartBreaks: false,
        pomodoroAutoStartNext: false,
        pomodoroSoundEnabled: true,
        pomodoroSoundVolume: 70,
        activeTimerSession: null,
      },
      sessionVersion: 1,
      tasks: [],
      habits: [],
      habitLogs: [],
      sleepLogs: [],
      goals: [],
      timeLogs: [],
      reviews: [],
      lastCarryOverDate: toDateKey(new Date()),
      pushSubscriptions: [],
      weeklyInsights: {},
    };
    this.users.set(userId, emptyRecord);
    return emptyRecord;
  }

  registerEmailPasswordUser(
    email: string,
    passwordHash: string,
    name?: string
  ): UserWorkspaceRecord | null {
    const normalizedEmail = email.trim().toLowerCase();
    if (this.userIdByEmail.has(normalizedEmail)) {
      return null;
    }
    const userId = `user-${crypto.createHash('sha256').update(normalizedEmail).digest('hex').slice(0, 24)}`;
    const inferredName =
      name?.trim() ||
      normalizedEmail
        .split('@')[0]
        .replace(/[._-]/g, ' ')
        .replace(/^\w/, (c) => c.toUpperCase());

    const record = this.ensureUser(userId, normalizedEmail, inferredName, false);
    record.passwordHash = passwordHash;
    this.userIdByEmail.set(normalizedEmail, userId);
    return record;
  }

  findUserByEmail(email: string): UserWorkspaceRecord | null {
    const normalizedEmail = email.trim().toLowerCase();
    const userId = this.userIdByEmail.get(normalizedEmail);
    if (!userId) return null;
    return this.users.get(userId) ?? null;
  }

  findUserById(userId: string): UserWorkspaceRecord | null {
    return this.users.get(userId) ?? null;
  }

  isSessionVersionValid(userId: string, tokenVersion?: number): boolean {
    const record = this.users.get(userId);
    if (!record) return true;
    return (record.sessionVersion ?? 1) === (tokenVersion ?? 1);
  }

  bumpSessionVersion(userId: string): number {
    const record = this.ensureUser(userId);
    record.sessionVersion = (record.sessionVersion ?? 1) + 1;
    return record.sessionVersion;
  }

  updatePasswordHash(userId: string, newPasswordHash: string): number {
    const record = this.ensureUser(userId);
    record.passwordHash = newPasswordHash;
    record.sessionVersion = (record.sessionVersion ?? 1) + 1;
    return record.sessionVersion;
  }

  updateUserEmail(userId: string, newEmail: string): boolean {
    const normalized = newEmail.trim().toLowerCase();
    const existingOwner = this.userIdByEmail.get(normalized);
    if (existingOwner && existingOwner !== userId) {
      return false;
    }
    const record = this.ensureUser(userId);
    if (record.profile.email) {
      this.userIdByEmail.delete(record.profile.email.toLowerCase());
    }
    record.profile.email = normalized;
    this.userIdByEmail.set(normalized, userId);
    return true;
  }

  getWorkspace(userId: string, opts?: { email?: string; name?: string }) {
    const record = this.ensureUser(
      userId,
      opts?.email,
      opts?.name
    );

    const now = new Date();
    const tzDateKey = getDateKeyInTimezone(now, record.profile.timezone);
    if (record.lastCarryOverDate !== tzDateKey) {
      record.tasks = applyMidnightCarryOver(record.tasks, now);
      record.lastCarryOverDate = tzDateKey;
    } else {
      record.tasks = applyAutoUrgency(record.tasks, now);
    }

    const dailyScore = calculateDailyScore({
      tasks: record.tasks,
      habits: record.habits,
      habitLogs: record.habitLogs,
      reviews: record.reviews,
      dateKey: tzDateKey,
    });
    const weeklyReport = computeWeeklyReport({
      tasks: record.tasks,
      habits: record.habits,
      habitLogs: record.habitLogs,
      reviews: record.reviews,
      timeLogs: record.timeLogs,
      now,
    });

    return {
      profile: record.profile,
      tasks: record.tasks.filter((t) => t.userId === userId && t.status !== 'deleted'),
      habits: record.habits
        .filter((h) => h.userId === userId)
        .map((h) => ({
          ...h,
          streak: calculateForgivingStreak(h, record.habitLogs),
        })),
      habitLogs: record.habitLogs.filter((l) => l.userId === userId),
      sleepLogs: record.sleepLogs.filter((s) => s.userId === userId),
      goals: record.goals.filter((g) => g.userId === userId),
      timeLogs: record.timeLogs.filter((tl) => tl.userId === userId),
      reviews: record.reviews.filter((r) => r.userId === userId),
      dailyScore,
      weeklyReport,
      cachedWeeklyInsight: weeklyReport.weekStart
        ? record.weeklyInsights[weeklyReport.weekStart]
          ? { weekStart: weeklyReport.weekStart, insightText: record.weeklyInsights[weeklyReport.weekStart] }
          : null
        : null,
    };
  }

  listTasks(userId: string, filters?: { quadrant?: Quadrant; date?: string }): Task[] {
    const record = this.ensureUser(userId);
    record.tasks = applyAutoUrgency(record.tasks, new Date());
    return record.tasks.filter((t) => {
      if (t.userId !== userId || t.status === 'deleted') return false;
      if (filters?.quadrant && t.quadrant !== filters.quadrant) return false;
      if (filters?.date && t.dueAt && !t.dueAt.startsWith(filters.date)) return false;
      return true;
    });
  }

  createTask(
    userId: string,
    input: {
      id?: string;
      title: string;
      notes?: string;
      urgent: boolean;
      important: boolean;
      dueAt?: string | null;
      estimateMin?: number;
      plannedStart?: string | null;
      goalId?: string | null;
      category?: TaskCategory;
    }
  ): Task {
    const record = this.ensureUser(userId);
    if (input.id) {
      const existingSameId = record.tasks.find((t) => t.id === input.id && t.userId === userId);
      if (existingSameId) return existingSameId;
    }
    const nowIso = new Date().toISOString();
    const raw: Task = {
      id: input.id || crypto.randomUUID(),
      userId,
      title: input.title,
      notes: input.notes ?? '',
      urgent: input.urgent,
      important: input.important,
      quadrant: computeQuadrant(input.urgent, input.important),
      dueAt: input.dueAt ?? null,
      estimateMin: input.estimateMin ?? 25,
      status: 'todo',
      carriedCount: 0,
      completedAt: null,
      createdAt: nowIso,
      plannedStart: input.plannedStart ?? null,
      goalId: input.goalId ?? null,
      category: input.category,
    };
    const [processed] = applyAutoUrgency([raw], new Date());
    record.tasks = [processed, ...record.tasks.filter((t) => t.id !== processed.id)];
    return processed;
  }

  updateTask(
    userId: string,
    taskId: string,
    updates: Partial<
      Pick<
        Task,
        | 'title'
        | 'notes'
        | 'urgent'
        | 'important'
        | 'dueAt'
        | 'estimateMin'
        | 'status'
        | 'plannedStart'
        | 'goalId'
        | 'category'
      >
    >
  ): Task | null {
    const record = this.ensureUser(userId);
    const idx = record.tasks.findIndex((t) => t.id === taskId && t.userId === userId);
    if (idx === -1) return null;

    const current = record.tasks[idx];
    const nextUrgent = updates.urgent ?? current.urgent;
    const nextImportant = updates.important ?? current.important;
    const nextStatus = updates.status ?? current.status;

    const updated: Task = {
      ...current,
      ...updates,
      urgent: nextUrgent,
      important: nextImportant,
      quadrant: computeQuadrant(nextUrgent, nextImportant),
      status: nextStatus,
      completedAt:
        nextStatus === 'done'
          ? current.completedAt || new Date().toISOString()
          : nextStatus === 'todo'
            ? null
            : current.completedAt,
    };

    const [processed] = applyAutoUrgency([updated], new Date());
    record.tasks[idx] = processed;
    return processed;
  }

  moveTaskQuadrant(userId: string, taskId: string, quadrant: Quadrant): Task | null {
    const record = this.ensureUser(userId);
    const idx = record.tasks.findIndex((t) => t.id === taskId && t.userId === userId);
    if (idx === -1) return null;

    const meta = QUADRANT_META[quadrant];
    record.tasks[idx] = {
      ...record.tasks[idx],
      urgent: meta.urgent,
      important: meta.important,
      quadrant,
      autoUrgent: false,
    };
    return record.tasks[idx];
  }

  deleteTask(userId: string, taskId: string): boolean {
    const record = this.ensureUser(userId);
    const idx = record.tasks.findIndex((t) => t.id === taskId && t.userId === userId);
    if (idx === -1) return false;
    record.tasks[idx] = { ...record.tasks[idx], status: 'deleted' };
    record.profile.top3TaskIds = record.profile.top3TaskIds.filter((id) => id !== taskId);
    return true;
  }

  bulkCarryOverUser(userId: string): Task[] {
    const record = this.ensureUser(userId);
    record.tasks = applyMidnightCarryOver(record.tasks, new Date());
    record.lastCarryOverDate = getDateKeyInTimezone(new Date(), record.profile.timezone);
    return record.tasks.filter((t) => t.status !== 'deleted');
  }

  runGlobalCarryOverCron(): { usersProcessed: number; tasksCarried: number } {
    let tasksCarried = 0;
    const now = new Date();
    for (const record of this.users.values()) {
      const beforeCarried = record.tasks.reduce((acc, t) => acc + t.carriedCount, 0);
      record.tasks = applyMidnightCarryOver(record.tasks, now);
      record.lastCarryOverDate = getDateKeyInTimezone(now, record.profile.timezone);
      const afterCarried = record.tasks.reduce((acc, t) => acc + t.carriedCount, 0);
      tasksCarried += Math.max(0, afterCarried - beforeCarried);
    }
    return { usersProcessed: this.users.size, tasksCarried };
  }

  createHabit(userId: string, name: string, targetPerDay: number, id?: string): Habit {
    const record = this.ensureUser(userId);
    if (id) {
      const existing = record.habits.find((h) => h.id === id && h.userId === userId);
      if (existing) return existing;
    }
    const habit: Habit = {
      id: id || crypto.randomUUID(),
      userId,
      name,
      targetPerDay,
      createdAt: new Date().toISOString(),
    };
    record.habits.push(habit);
    return habit;
  }

  deleteHabit(userId: string, habitId: string): boolean {
    const record = this.ensureUser(userId);
    const before = record.habits.length;
    record.habits = record.habits.filter((h) => !(h.id === habitId && h.userId === userId));
    record.habitLogs = record.habitLogs.filter((l) => !(l.habitId === habitId && l.userId === userId));
    return record.habits.length < before;
  }

  logHabit(userId: string, habitId: string, date: string, value: number): HabitLog | null {
    const record = this.ensureUser(userId);
    const habit = record.habits.find((h) => h.id === habitId && h.userId === userId);
    if (!habit) return null;

    const existing = record.habitLogs.find(
      (l) => l.habitId === habitId && l.userId === userId && l.date === date
    );
    if (existing) {
      existing.value = value;
      return existing;
    }

    const created: HabitLog = {
      id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      habitId,
      userId,
      date,
      value,
    };
    record.habitLogs.push(created);
    return created;
  }

  upsertSleepLog(userId: string, date: string, bedtime: string, hours: number): SleepLog {
    const record = this.ensureUser(userId);
    const existing = record.sleepLogs.find((s) => s.date === date && s.userId === userId);
    if (existing) {
      existing.bedtime = bedtime;
      existing.hours = hours;
      return existing;
    }
    const entry: SleepLog = {
      id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      date,
      bedtime,
      hours,
    };
    record.sleepLogs.push(entry);
    return entry;
  }

  createGoal(
    userId: string,
    title: string,
    category: GoalCategory,
    weeklyTargetHours: number,
    id?: string
  ): Goal {
    const record = this.ensureUser(userId);
    if (id) {
      const existing = record.goals.find((g) => g.id === id && g.userId === userId);
      if (existing) return existing;
    }
    const goal: Goal = {
      id: id || crypto.randomUUID(),
      userId,
      title,
      category,
      weeklyTargetHours,
      createdAt: new Date().toISOString(),
    };
    record.goals.push(goal);
    return goal;
  }

  deleteGoal(userId: string, goalId: string): boolean {
    const record = this.ensureUser(userId);
    const before = record.goals.length;
    record.goals = record.goals.filter((g) => !(g.id === goalId && g.userId === userId));
    if (record.goals.length < before) {
      record.tasks = record.tasks.map((t) => (t.goalId === goalId ? { ...t, goalId: null } : t));
      return true;
    }
    return false;
  }

  logTimeSession(
    userId: string,
    taskId: string,
    startedAt: string,
    endedAt: string,
    distractedCount = 0,
    id?: string
  ): TimeLog | null {
    const record = this.ensureUser(userId);
    const ownsTask = record.tasks.some((t) => t.id === taskId && t.userId === userId);
    if (!ownsTask) return null;
    if (id) {
      const existing = record.timeLogs.find((l) => l.id === id && l.userId === userId);
      if (existing) return existing;
    }

    const entry: TimeLog = {
      id: id || crypto.randomUUID(),
      taskId,
      userId,
      startedAt,
      endedAt,
      distractedCount,
    };
    record.timeLogs.push(entry);
    return entry;
  }

  upsertReview(
    userId: string,
    input: {
      date: string;
      mood: number;
      energy: number;
      wentWell: string;
      didnt: string;
      fix: string;
      q2WatchTaskId?: string | null;
    }
  ): { review: Review; tasks: Task[] } {
    const record = this.ensureUser(userId);
    const existing = record.reviews.find((r) => r.date === input.date && r.userId === userId);
    let savedReview: Review;
    if (existing) {
      Object.assign(existing, input);
      savedReview = existing;
    } else {
      const created: Review = {
        id: `rev-${Date.now()}`,
        userId,
        createdAt: new Date().toISOString(),
        ...input,
      };
      record.reviews.push(created);
      savedReview = created;
    }

    // Carry forward any unfinished past-due tasks gently on review save
    record.tasks = applyMidnightCarryOver(record.tasks, new Date());
    return {
      review: savedReview,
      tasks: record.tasks.filter((t) => t.userId === userId && t.status !== 'deleted'),
    };
  }

  updateSettings(
    userId: string,
    updates: {
      name?: string;
      timezone?: string;
      theme?: 'light' | 'dark';
      pushEnabled?: boolean;
      analyticsConsent?: boolean;
      onboardingCompleted?: boolean;
      primaryGoal?: 'study' | 'fitness' | 'work' | 'mix';
      reviewReminderTime?: string;
      dailyAvailableHours?: number;
      quietHoursStart?: string;
      quietHoursEnd?: string;
      top3TaskIds?: string[];
      pomodoroFocusMin?: number;
      pomodoroShortBreakMin?: number;
      pomodoroLongBreakMin?: number;
      pomodoroSessionsBeforeLong?: number;
      pomodoroAutoStartBreaks?: boolean;
      pomodoroAutoStartNext?: boolean;
      pomodoroSoundEnabled?: boolean;
      pomodoroSoundVolume?: number;
      activeTimerSession?: TimerSessionSnapshot | null;
      pushSubscription?: { endpoint: string; keys: Record<string, string> };
    }
  ): UserProfile {
    const record = this.ensureUser(userId);
    if (updates.name !== undefined) record.profile.name = updates.name;
    if (updates.timezone !== undefined) record.profile.timezone = updates.timezone;
    if (updates.theme !== undefined) record.profile.theme = updates.theme;
    if (updates.pushEnabled !== undefined) record.profile.pushEnabled = updates.pushEnabled;
    if (updates.analyticsConsent !== undefined) record.profile.analyticsConsent = updates.analyticsConsent;
    if (updates.onboardingCompleted !== undefined) {
      record.profile.onboardingCompleted = updates.onboardingCompleted;
    }
    if (updates.primaryGoal !== undefined) record.profile.primaryGoal = updates.primaryGoal;
    if (updates.reviewReminderTime !== undefined) {
      record.profile.reviewReminderTime = updates.reviewReminderTime;
    }
    if (updates.dailyAvailableHours !== undefined) {
      record.profile.dailyAvailableHours = updates.dailyAvailableHours;
    }
    if (updates.quietHoursStart !== undefined) {
      record.profile.quietHoursStart = updates.quietHoursStart;
    }
    if (updates.quietHoursEnd !== undefined) {
      record.profile.quietHoursEnd = updates.quietHoursEnd;
    }
    if (updates.top3TaskIds !== undefined) {
      record.profile.top3TaskIds = updates.top3TaskIds;
    }
    if (updates.pomodoroFocusMin !== undefined) {
      record.profile.pomodoroFocusMin = updates.pomodoroFocusMin;
    }
    if (updates.pomodoroShortBreakMin !== undefined) {
      record.profile.pomodoroShortBreakMin = updates.pomodoroShortBreakMin;
    }
    if (updates.pomodoroLongBreakMin !== undefined) {
      record.profile.pomodoroLongBreakMin = updates.pomodoroLongBreakMin;
    }
    if (updates.pomodoroSessionsBeforeLong !== undefined) {
      record.profile.pomodoroSessionsBeforeLong = updates.pomodoroSessionsBeforeLong;
    }
    if (updates.pomodoroAutoStartBreaks !== undefined) {
      record.profile.pomodoroAutoStartBreaks = updates.pomodoroAutoStartBreaks;
    }
    if (updates.pomodoroAutoStartNext !== undefined) {
      record.profile.pomodoroAutoStartNext = updates.pomodoroAutoStartNext;
    }
    if (updates.pomodoroSoundEnabled !== undefined) {
      record.profile.pomodoroSoundEnabled = updates.pomodoroSoundEnabled;
    }
    if (updates.pomodoroSoundVolume !== undefined) {
      record.profile.pomodoroSoundVolume = updates.pomodoroSoundVolume;
    }
    if (updates.activeTimerSession !== undefined) {
      record.profile.activeTimerSession = updates.activeTimerSession;
    }
    if (updates.pushSubscription) {
      record.pushSubscriptions = [
        ...record.pushSubscriptions.filter((s) => s.endpoint !== updates.pushSubscription!.endpoint),
        updates.pushSubscription,
      ];
    }
    return record.profile;
  }

  importLocalWorkspace(
    userId: string,
    payload: {
      tasks?: {
        id?: string;
        title: string;
        notes?: string;
        urgent: boolean;
        important: boolean;
        dueAt?: string | null;
        estimateMin?: number;
        plannedStart?: string | null;
        goalId?: string | null;
        category?: TaskCategory;
      }[];
      habits?: { id?: string; name: string; targetPerDay?: number }[];
      pomodoroSettings?: Partial<UserProfile>;
      activeTimerSession?: TimerSessionSnapshot | null;
    }
  ) {
    const record = this.ensureUser(userId);
    for (const item of payload.tasks ?? []) {
      const duplicateByTitle = record.tasks.some(
        (t) =>
          t.status !== 'deleted' &&
          t.title.trim().toLowerCase() === item.title.trim().toLowerCase()
      );
      if (!duplicateByTitle) {
        this.createTask(userId, item);
      }
    }
    for (const habit of payload.habits ?? []) {
      const duplicateHabit = record.habits.some(
        (h) => h.name.trim().toLowerCase() === habit.name.trim().toLowerCase()
      );
      if (!duplicateHabit) {
        this.createHabit(userId, habit.name, habit.targetPerDay ?? 1, habit.id);
      }
    }
    if (payload.pomodoroSettings) {
      this.updateSettings(userId, payload.pomodoroSettings);
    }
    if (payload.activeTimerSession !== undefined) {
      this.updateSettings(userId, { activeTimerSession: payload.activeTimerSession });
    }
    return this.getWorkspace(userId);
  }

  recordAiCall(dateKey: string): void {
    this.aiCallsTodayByDate.set(dateKey, (this.aiCallsTodayByDate.get(dateKey) ?? 0) + 1);
  }

  submitFeedback(
    userId: string,
    input: { category: 'bug' | 'feedback' | 'feature'; message: string; page: string; viewport: string }
  ): FeedbackRecord {
    const entry: FeedbackRecord = {
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.feedbackList.push(entry);
    return entry;
  }

  getAdminSummary(): {
    totalUsers: number;
    activeToday: number;
    aiCallsToday: number;
    feedbackCount: number;
  } {
    const todayKey = toDateKey(new Date());
    const utcDay = new Date().toISOString().slice(0, 10);
    let activeToday = 0;

    for (const record of this.users.values()) {
      const hasTaskToday = record.tasks.some(
        (t) => t.createdAt.startsWith(utcDay) || (t.completedAt && t.completedAt.startsWith(utcDay))
      );
      const hasHabitToday = record.habitLogs.some((l) => l.date === todayKey && l.value > 0);
      const hasReviewToday = record.reviews.some((r) => r.date === todayKey);
      if (hasTaskToday || hasHabitToday || hasReviewToday) {
        activeToday += 1;
      }
    }

    return {
      totalUsers: this.users.size,
      activeToday,
      aiCallsToday: this.aiCallsTodayByDate.get(utcDay) ?? 0,
      feedbackCount: this.feedbackList.length,
    };
  }

  saveWeeklyInsight(userId: string, weekStart: string, insightText: string): void {
    const record = this.ensureUser(userId);
    record.weeklyInsights[weekStart] = insightText;
  }

  exportUserData(userId: string) {
    const record = this.ensureUser(userId);
    return {
      exportedAt: new Date().toISOString(),
      profile: record.profile,
      tasks: record.tasks.filter((t) => t.userId === userId && t.status !== 'deleted'),
      habits: record.habits.filter((h) => h.userId === userId),
      habitLogs: record.habitLogs.filter((l) => l.userId === userId),
      sleepLogs: record.sleepLogs.filter((s) => s.userId === userId),
      goals: record.goals.filter((g) => g.userId === userId),
      timeLogs: record.timeLogs.filter((tl) => tl.userId === userId),
      reviews: record.reviews.filter((r) => r.userId === userId),
    };
  }

  deleteAccount(userId: string): boolean {
    const existing = this.users.get(userId);
    if (existing?.profile.email) {
      this.userIdByEmail.delete(existing.profile.email.toLowerCase());
    }
    this.feedbackList = this.feedbackList.filter((f) => f.userId !== userId);
    return this.users.delete(userId);
  }
}

export const rewindRepo = new RewindRepository();
