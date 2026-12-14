import crypto from 'crypto';
import {
  addDaysToDateKey,
  applyAutoUrgency,
  applyMidnightCarryOver,
  calculateDailyScore,
  calculateForgivingStreak,
  computeQuadrant,
  computeWeeklyReport,
  deterministicRepeatTaskId,
  generateRepeatInstancesForDate,
  getDateKeyInTimezone,
  getDatePartsInTimezone,
  isRepeatDueOnDate,
  QUADRANT_META,
  toDateKey,
  zonedDateTimeToIso,
} from '../src/lib/rewindLogic.js';
import {
  Goal,
  GoalCategory,
  GroupActivity,
  GroupHelpReply,
  GroupNote,
  GroupRole,
  GroupSyllabusSubject,
  GroupSyllabusTopic,
  GroupSyllabusUnit,
  GroupTask,
  GroupTimerState,
  GroupTopicHelp,
  GroupTopicHelper,
  GroupTopicProgress,
  Habit,
  HabitLog,
  Quadrant,
  RepeatFrequency,
  Review,
  SleepLog,
  StudyGroup,
  StudyGroupMember,
  SyllabusSubject,
  SyllabusTopic,
  SyllabusTopicStatus,
  SyllabusUnit,
  Task,
  TaskCategory,
  TaskRepeat,
  TaskScope,
  TimeLog,
  TimerSessionSnapshot,
  UserProfile,
} from '../src/types/rewind.js';

export interface FeedbackRecord {
  id: string;
  userId: string | null;
  userEmail?: string;
  category: 'bug' | 'feedback' | 'feature';
  message: string;
  page: string;
  viewport: string;
  appVersion: string;
  userAgent: string;
  emailStatus: 'pending' | 'sent' | 'failed';
  emailAttempts: number;
  lastEmailError: string | null;
  lastAttemptAt: string | null;
  nextRetryAt: string | null;
  createdAt: string;
}

export interface UserWorkspaceRecord {
  profile: UserProfile;
  passwordHash?: string;
  sessionVersion: number;
  tasks: Task[];
  taskRepeats: TaskRepeat[];
  habits: Habit[];
  habitLogs: HabitLog[];
  sleepLogs: SleepLog[];
  goals: Goal[];
  timeLogs: TimeLog[];
  reviews: Review[];
  lastCarryOverDate: string;
  syllabusSubjects: SyllabusSubject[];
  syllabusUnits: SyllabusUnit[];
  syllabusTopics: SyllabusTopic[];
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
  private studyGroups = new Map<string, StudyGroup>();
  private studyGroupMembers = new Map<string, StudyGroupMember[]>();
  private groupSubjects = new Map<string, GroupSyllabusSubject[]>();
  private groupUnits = new Map<string, GroupSyllabusUnit[]>();
  private groupTopics = new Map<string, GroupSyllabusTopic[]>();
  private groupProgress = new Map<string, GroupTopicProgress[]>();
  private groupTasks = new Map<string, GroupTask[]>();
  private groupNotes = new Map<string, GroupNote[]>();
  private groupTimers = new Map<string, GroupTimerState>();
  private groupHelp = new Map<string, GroupTopicHelp[]>();
  private groupTopicHelpers = new Map<string, GroupTopicHelper[]>();
  private groupActivity = new Map<string, GroupActivity[]>();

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
      taskRepeats: [],
      habits: [],
      habitLogs: [],
      sleepLogs: [],
      goals: [],
      timeLogs: [],
      reviews: [],
      lastCarryOverDate: toDateKey(new Date()),
      syllabusSubjects: [],
      syllabusUnits: [],
      syllabusTopics: [],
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

  private reconcileUserRepeatsAndCarryOver(record: UserWorkspaceRecord, now = new Date()): void {
    const tz = record.profile.timezone;
    const tzDateKey = getDatePartsInTimezone(now, tz).dateKey;

    if (record.lastCarryOverDate !== tzDateKey) {
      record.tasks = applyMidnightCarryOver(record.tasks, now, tz);
      record.lastCarryOverDate = tzDateKey;
    } else {
      // Always ensure any stale past-day repeating instance is closed as skipped without waiting for flag
      let changed = false;
      record.tasks = record.tasks.map((t) => {
        if (t.repeatId && (t.status === 'todo' || t.status === 'carried')) {
          const occ =
            t.occurrenceDate || (t.dueAt ? getDatePartsInTimezone(new Date(t.dueAt), tz).dateKey : null);
          if (occ && occ < tzDateKey) {
            changed = true;
            return { ...t, status: 'skipped' as const, updatedAt: now.toISOString() };
          }
        }
        return t;
      });
      if (changed || record.tasks.length > 0) {
        record.tasks = applyAutoUrgency(record.tasks, now);
      }
    }

    const generated = generateRepeatInstancesForDate({
      rules: record.taskRepeats,
      existingTasks: record.tasks,
      userId: record.profile.id,
      now,
      timezone: tz,
    });
    if (generated.length > 0) {
      record.tasks = [...generated, ...record.tasks];
    }
  }

  getWorkspace(userId: string, opts?: { email?: string; name?: string; now?: Date }) {
    const record = this.ensureUser(userId, opts?.email, opts?.name);
    const now = opts?.now ?? new Date();
    this.reconcileUserRepeatsAndCarryOver(record, now);

    const tzDateKey = getDateKeyInTimezone(now, record.profile.timezone);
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
      taskRepeats: record.taskRepeats.filter((r) => r.userId === userId),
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
    this.reconcileUserRepeatsAndCarryOver(record, new Date());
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
      repeat?: {
        frequency: RepeatFrequency;
        daysOfWeek?: number[];
        startDate?: string;
        endDate?: string | null;
        timeOfDay?: string | null;
      } | null;
    },
    now = new Date()
  ): { task: Task | null; taskRepeat: TaskRepeat | null } {
    const record = this.ensureUser(userId);
    if (input.id && !input.repeat) {
      const existingSameId = record.tasks.find((t) => t.id === input.id && t.userId === userId);
      if (existingSameId) return { task: existingSameId, taskRepeat: null };
    }

    const nowIso = now.toISOString();
    const tz = record.profile.timezone;
    const todayParts = getDatePartsInTimezone(now, tz);

    if (input.repeat) {
      const startDate = input.repeat.startDate || todayParts.dateKey;
      const derivedTime =
        input.repeat.timeOfDay !== undefined
          ? input.repeat.timeOfDay
          : input.dueAt
            ? new Intl.DateTimeFormat('en-CA', {
                timeZone: tz,
                hour: '2-digit',
                minute: '2-digit',
                hourCycle: 'h23',
              }).format(new Date(input.dueAt))
            : null;
      const ruleId = crypto.randomUUID();
      const rule: TaskRepeat = {
        id: ruleId,
        userId,
        title: input.title,
        notes: input.notes ?? '',
        urgent: input.urgent,
        important: input.important,
        estimateMin: input.estimateMin ?? 25,
        timeOfDay: derivedTime,
        frequency: input.repeat.frequency,
        daysOfWeek: input.repeat.daysOfWeek ?? [],
        startDate,
        endDate: input.repeat.endDate ?? null,
        paused: false,
        timezone: tz,
        goalId: input.goalId ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      record.taskRepeats = [rule, ...record.taskRepeats];

      let todayTask: Task | null = null;
      if (isRepeatDueOnDate(rule, todayParts.dateKey, todayParts.dayOfWeek)) {
        const dueAt = zonedDateTimeToIso(todayParts.dateKey, rule.timeOfDay ?? null, tz);
        const raw: Task = {
          id: input.id || deterministicRepeatTaskId(rule.id, todayParts.dateKey),
          userId,
          title: rule.title,
          notes: rule.notes,
          urgent: rule.urgent,
          important: rule.important,
          quadrant: computeQuadrant(rule.urgent, rule.important),
          dueAt,
          estimateMin: rule.estimateMin,
          status: 'todo',
          carriedCount: 0,
          completedAt: null,
          createdAt: nowIso,
          plannedStart: input.plannedStart ?? null,
          goalId: rule.goalId ?? null,
          category: input.category,
          repeatId: rule.id,
          occurrenceDate: todayParts.dateKey,
          updatedAt: nowIso,
        };
        const [processed] = applyAutoUrgency([raw], now);
        record.tasks = [processed, ...record.tasks.filter((t) => t.id !== processed.id)];
        todayTask = processed;
      }
      return { task: todayTask, taskRepeat: rule };
    }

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
      repeatId: null,
      occurrenceDate: null,
      updatedAt: nowIso,
    };
    const [processed] = applyAutoUrgency([raw], now);
    record.tasks = [processed, ...record.tasks.filter((t) => t.id !== processed.id)];
    return { task: processed, taskRepeat: null };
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
    > & {
      expectedUpdatedAt?: string;
      scope?: TaskScope;
      repeat?: {
        frequency: RepeatFrequency;
        daysOfWeek?: number[];
        startDate?: string;
        endDate?: string | null;
        timeOfDay?: string | null;
      } | null;
    }
  ): { conflict: true; task: Task } | { conflict: false; task: Task; taskRepeats: TaskRepeat[] } | null {
    const record = this.ensureUser(userId);
    const idx = record.tasks.findIndex((t) => t.id === taskId && t.userId === userId);
    if (idx === -1) return null;

    const current = record.tasks[idx];
    if (
      updates.expectedUpdatedAt &&
      current.updatedAt &&
      updates.expectedUpdatedAt !== current.updatedAt
    ) {
      return { conflict: true, task: current };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const tz = record.profile.timezone;
    const todayKey = getDatePartsInTimezone(now, tz).dateKey;

    // Completed task edit: preserve completion record and scores (only allow title/notes edits unless unchecking done)
    const isCompletedEdit = current.status === 'done' && (updates.status === undefined || updates.status === 'done');
    const safeUpdates = isCompletedEdit
      ? {
          title: updates.title,
          notes: updates.notes,
        }
      : updates;

    const nextTitle = safeUpdates.title ?? current.title;
    const nextNotes = safeUpdates.notes ?? current.notes;
    const nextUrgent = safeUpdates.urgent ?? current.urgent;
    const nextImportant = safeUpdates.important ?? current.important;
    const nextEstimateMin = safeUpdates.estimateMin ?? current.estimateMin;
    const nextDueAt = safeUpdates.dueAt !== undefined ? safeUpdates.dueAt : current.dueAt;
    const nextStatus = safeUpdates.status ?? current.status;
    const nextGoalId = safeUpdates.goalId !== undefined ? safeUpdates.goalId : current.goalId;

    let nextRepeatId = current.repeatId ?? null;
    let nextOccurrenceDate = current.occurrenceDate ?? null;

    // Adding a repeat rule to an existing non-repeating task
    if (!current.repeatId && updates.repeat && !isCompletedEdit) {
      const ruleId = crypto.randomUUID();
      const occDate = current.dueAt
        ? getDatePartsInTimezone(new Date(current.dueAt), tz).dateKey
        : todayKey;
      const newRule: TaskRepeat = {
        id: ruleId,
        userId,
        title: nextTitle,
        notes: nextNotes,
        urgent: nextUrgent,
        important: nextImportant,
        estimateMin: nextEstimateMin,
        timeOfDay: updates.repeat.timeOfDay ?? null,
        frequency: updates.repeat.frequency,
        daysOfWeek: updates.repeat.daysOfWeek ?? [],
        startDate: updates.repeat.startDate || occDate,
        endDate: updates.repeat.endDate ?? null,
        paused: false,
        timezone: tz,
        goalId: nextGoalId ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      record.taskRepeats = [newRule, ...record.taskRepeats];
      nextRepeatId = newRule.id;
      nextOccurrenceDate = occDate;
    } else if (current.repeatId && updates.scope && updates.scope !== 'one' && !isCompletedEdit) {
      const ruleIdx = record.taskRepeats.findIndex(
        (r) => r.id === current.repeatId && r.userId === userId
      );
      if (ruleIdx !== -1) {
        const oldRule = record.taskRepeats[ruleIdx];
        const effectiveDate = current.occurrenceDate || todayKey;

        if (updates.scope === 'future') {
          if (oldRule.startDate < effectiveDate) {
            record.taskRepeats[ruleIdx] = {
              ...oldRule,
              endDate: addDaysToDateKey(effectiveDate, -1),
              updatedAt: nowIso,
            };

            if (updates.repeat === null) {
              nextRepeatId = null;
            } else {
              const newRuleId = crypto.randomUUID();
              const newRule: TaskRepeat = {
                ...oldRule,
                id: newRuleId,
                title: nextTitle,
                notes: nextNotes,
                urgent: nextUrgent,
                important: nextImportant,
                estimateMin: nextEstimateMin,
                timeOfDay:
                  updates.repeat?.timeOfDay !== undefined
                    ? updates.repeat.timeOfDay
                    : oldRule.timeOfDay,
                frequency: updates.repeat?.frequency ?? oldRule.frequency,
                daysOfWeek: updates.repeat?.daysOfWeek ?? oldRule.daysOfWeek,
                startDate: effectiveDate,
                endDate: updates.repeat?.endDate !== undefined ? updates.repeat.endDate : oldRule.endDate,
                goalId: nextGoalId ?? null,
                createdAt: nowIso,
                updatedAt: nowIso,
              };
              record.taskRepeats = [newRule, ...record.taskRepeats];
              nextRepeatId = newRule.id;
              record.tasks = record.tasks.map((t) => {
                if (
                  t.id !== taskId &&
                  t.repeatId === oldRule.id &&
                  (t.status === 'todo' || t.status === 'carried') &&
                  t.occurrenceDate &&
                  t.occurrenceDate >= effectiveDate
                ) {
                  return applyAutoUrgency(
                    [
                      {
                        ...t,
                        repeatId: newRule.id,
                        title: nextTitle,
                        notes: nextNotes,
                        urgent: nextUrgent,
                        important: nextImportant,
                        quadrant: computeQuadrant(nextUrgent, nextImportant),
                        estimateMin: nextEstimateMin,
                        updatedAt: nowIso,
                      },
                    ],
                    now
                  )[0];
                }
                return t;
              });
            }
          } else {
            // Rule started today or later -> update in place
            if (updates.repeat === null) {
              record.taskRepeats = record.taskRepeats.filter((r) => r.id !== oldRule.id);
              nextRepeatId = null;
            } else {
              record.taskRepeats[ruleIdx] = {
                ...oldRule,
                title: nextTitle,
                notes: nextNotes,
                urgent: nextUrgent,
                important: nextImportant,
                estimateMin: nextEstimateMin,
                timeOfDay:
                  updates.repeat?.timeOfDay !== undefined
                    ? updates.repeat.timeOfDay
                    : oldRule.timeOfDay,
                frequency: updates.repeat?.frequency ?? oldRule.frequency,
                daysOfWeek: updates.repeat?.daysOfWeek ?? oldRule.daysOfWeek,
                endDate: updates.repeat?.endDate !== undefined ? updates.repeat.endDate : oldRule.endDate,
                goalId: nextGoalId ?? null,
                updatedAt: nowIso,
              };
            }
          }
        } else if (updates.scope === 'all') {
          if (updates.repeat === null) {
            record.taskRepeats = record.taskRepeats.filter((r) => r.id !== oldRule.id);
            nextRepeatId = null;
            record.tasks = record.tasks.map((t) =>
              t.repeatId === oldRule.id ? { ...t, repeatId: null } : t
            );
          } else {
            record.taskRepeats[ruleIdx] = {
              ...oldRule,
              title: nextTitle,
              notes: nextNotes,
              urgent: nextUrgent,
              important: nextImportant,
              estimateMin: nextEstimateMin,
              timeOfDay:
                updates.repeat?.timeOfDay !== undefined
                  ? updates.repeat.timeOfDay
                  : oldRule.timeOfDay,
              frequency: updates.repeat?.frequency ?? oldRule.frequency,
              daysOfWeek: updates.repeat?.daysOfWeek ?? oldRule.daysOfWeek,
              endDate: updates.repeat?.endDate !== undefined ? updates.repeat.endDate : oldRule.endDate,
              goalId: nextGoalId ?? null,
              updatedAt: nowIso,
            };
            // Update other untouched active instances for this rule while keeping done/skipped history intact
            record.tasks = record.tasks.map((t) => {
              if (
                t.id !== taskId &&
                t.repeatId === oldRule.id &&
                (t.status === 'todo' || t.status === 'carried')
              ) {
                return applyAutoUrgency(
                  [
                    {
                      ...t,
                      title: nextTitle,
                      notes: nextNotes,
                      urgent: nextUrgent,
                      important: nextImportant,
                      quadrant: computeQuadrant(nextUrgent, nextImportant),
                      estimateMin: nextEstimateMin,
                      goalId: nextGoalId ?? null,
                      updatedAt: nowIso,
                    },
                  ],
                  now
                )[0];
              }
              return t;
            });
          }
        }
      }
    }

    const updated: Task = {
      ...current,
      title: nextTitle,
      notes: nextNotes,
      urgent: nextUrgent,
      important: nextImportant,
      quadrant: computeQuadrant(nextUrgent, nextImportant),
      dueAt: nextDueAt,
      estimateMin: nextEstimateMin,
      status: nextStatus,
      plannedStart:
        safeUpdates.plannedStart !== undefined ? safeUpdates.plannedStart : current.plannedStart,
      goalId: nextGoalId,
      category: safeUpdates.category !== undefined ? safeUpdates.category : current.category,
      repeatId: nextRepeatId,
      occurrenceDate: nextOccurrenceDate,
      updatedAt: nowIso,
      completedAt:
        nextStatus === 'done'
          ? current.completedAt || nowIso
          : nextStatus === 'todo' || nextStatus === 'skipped'
            ? null
            : current.completedAt,
    };

    const [processed] = applyAutoUrgency([updated], now);
    const targetIdx = record.tasks.findIndex((t) => t.id === taskId && t.userId === userId);
    if (targetIdx !== -1) {
      record.tasks[targetIdx] = processed;
    }
    return { conflict: false, task: processed, taskRepeats: record.taskRepeats };
  }

  updateTaskRepeat(
    userId: string,
    repeatId: string,
    updates: Partial<
      Pick<
        TaskRepeat,
        | 'title'
        | 'notes'
        | 'urgent'
        | 'important'
        | 'estimateMin'
        | 'timeOfDay'
        | 'frequency'
        | 'daysOfWeek'
        | 'endDate'
        | 'paused'
      >
    >
  ): TaskRepeat | null {
    const record = this.ensureUser(userId);
    const idx = record.taskRepeats.findIndex((r) => r.id === repeatId && r.userId === userId);
    if (idx === -1) return null;
    const nowIso = new Date().toISOString();
    const updated: TaskRepeat = {
      ...record.taskRepeats[idx],
      ...updates,
      updatedAt: nowIso,
    };
    record.taskRepeats[idx] = updated;
    return updated;
  }

  deleteTaskRepeat(userId: string, repeatId: string): boolean {
    const record = this.ensureUser(userId);
    const exists = record.taskRepeats.some((r) => r.id === repeatId && r.userId === userId);
    if (!exists) return false;
    record.taskRepeats = record.taskRepeats.filter((r) => !(r.id === repeatId && r.userId === userId));
    // Soft-delete unfinished instances, detach completed/skipped history so history stays intact
    record.tasks = record.tasks.map((t) => {
      if (t.repeatId !== repeatId) return t;
      if (t.status === 'todo' || t.status === 'carried') {
        return { ...t, status: 'deleted' as const, repeatId: null };
      }
      return { ...t, repeatId: null };
    });
    return true;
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
      updatedAt: new Date().toISOString(),
    };
    return record.tasks[idx];
  }

  deleteTask(userId: string, taskId: string, scope: TaskScope = 'one'): boolean {
    const record = this.ensureUser(userId);
    const idx = record.tasks.findIndex((t) => t.id === taskId && t.userId === userId);
    if (idx === -1) return false;
    const target = record.tasks[idx];
    const now = new Date();
    const tz = record.profile.timezone;
    const todayKey = getDatePartsInTimezone(now, tz).dateKey;

    if (!target.repeatId || scope === 'one') {
      record.tasks[idx] = { ...target, status: 'deleted', updatedAt: now.toISOString() };
      record.profile.top3TaskIds = record.profile.top3TaskIds.filter((id) => id !== taskId);
      return true;
    }

    const repeatId = target.repeatId;
    const effectiveDate = target.occurrenceDate || todayKey;

    if (scope === 'future') {
      const ruleIdx = record.taskRepeats.findIndex(
        (r) => r.id === repeatId && r.userId === userId
      );
      if (ruleIdx !== -1) {
        const rule = record.taskRepeats[ruleIdx];
        const endDate = addDaysToDateKey(effectiveDate, -1);
        record.taskRepeats[ruleIdx] = {
          ...rule,
          endDate,
          paused: endDate < rule.startDate ? true : rule.paused,
          updatedAt: now.toISOString(),
        };
      }
      record.tasks = record.tasks.map((t) => {
        if (
          t.repeatId === repeatId &&
          (t.status === 'todo' || t.status === 'carried') &&
          (!t.occurrenceDate || t.occurrenceDate >= effectiveDate)
        ) {
          return { ...t, status: 'deleted' as const, updatedAt: now.toISOString() };
        }
        return t;
      });
    } else if (scope === 'all') {
      this.deleteTaskRepeat(userId, repeatId);
    }

    record.profile.top3TaskIds = record.profile.top3TaskIds.filter((id) => id !== taskId);
    return true;
  }

  bulkCarryOverUser(userId: string, now = new Date()): Task[] {
    const record = this.ensureUser(userId);
    record.lastCarryOverDate = '';
    this.reconcileUserRepeatsAndCarryOver(record, now);
    return record.tasks.filter((t) => t.status !== 'deleted');
  }

  runGlobalCarryOverCron(now = new Date()): { usersProcessed: number; tasksCarried: number } {
    let tasksCarried = 0;
    for (const record of this.users.values()) {
      const beforeCarried = record.tasks.reduce((acc, t) => acc + t.carriedCount, 0);
      record.lastCarryOverDate = '';
      this.reconcileUserRepeatsAndCarryOver(record, now);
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

  updateHabit(
    userId: string,
    habitId: string,
    patch: { name?: string; targetPerDay?: number }
  ): Habit | null {
    const record = this.ensureUser(userId);
    const habit = record.habits.find((h) => h.id === habitId && h.userId === userId);
    if (!habit) return null;
    if (patch.name !== undefined) habit.name = patch.name;
    if (patch.targetPerDay !== undefined) habit.targetPerDay = patch.targetPerDay;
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
    input: {
      category: 'bug' | 'feedback' | 'feature';
      message: string;
      page: string;
      viewport: string;
      appVersion?: string;
      userAgent?: string;
      userEmail?: string;
    }
  ): FeedbackRecord {
    const entry: FeedbackRecord = {
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      userEmail: input.userEmail,
      category: input.category,
      message: input.message,
      page: input.page,
      viewport: input.viewport,
      appVersion: input.appVersion || '0.1.0',
      userAgent: input.userAgent || 'unknown',
      emailStatus: 'pending',
      emailAttempts: 0,
      lastEmailError: null,
      lastAttemptAt: null,
      nextRetryAt: null,
      createdAt: new Date().toISOString(),
    };
    this.feedbackList.push(entry);
    return entry;
  }

  updateFeedbackEmailStatus(
    feedbackId: string,
    patch: {
      emailStatus: 'pending' | 'sent' | 'failed';
      emailAttempts: number;
      lastEmailError: string | null;
      lastAttemptAt: string;
      nextRetryAt: string | null;
    }
  ): FeedbackRecord | null {
    const found = this.feedbackList.find((f) => f.id === feedbackId);
    if (!found) return null;
    found.emailStatus = patch.emailStatus;
    found.emailAttempts = patch.emailAttempts;
    found.lastEmailError = patch.lastEmailError;
    found.lastAttemptAt = patch.lastAttemptAt;
    found.nextRetryAt = patch.nextRetryAt;
    return found;
  }

  listRetryableFeedback(nowIso = new Date().toISOString(), limit = 20): FeedbackRecord[] {
    const nowMs = Date.parse(nowIso);
    return this.feedbackList
      .filter((f) => {
        if (f.emailStatus === 'sent') return false;
        if (f.emailAttempts >= 5) return false;
        if (f.emailStatus === 'pending' && nowMs - Date.parse(f.createdAt) < 60_000) return false;
        if (f.nextRetryAt && Date.parse(f.nextRetryAt) > nowMs) return false;
        return true;
      })
      .slice(0, limit);
  }

  getFeedbackById(feedbackId: string): FeedbackRecord | null {
    return this.feedbackList.find((f) => f.id === feedbackId) ?? null;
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
      taskRepeats: record.taskRepeats.filter((r) => r.userId === userId),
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

  getSyllabus(userId: string): {
    subjects: SyllabusSubject[];
    units: SyllabusUnit[];
    topics: SyllabusTopic[];
  } {
    const record = this.ensureUser(userId);
    return {
      subjects: [...record.syllabusSubjects],
      units: [...record.syllabusUnits].sort((a, b) => a.position - b.position),
      topics: [...record.syllabusTopics].sort((a, b) => a.position - b.position),
    };
  }

  createSyllabusSubject(
    userId: string,
    title: string,
    examDate: string | null = null,
    id?: string
  ): SyllabusSubject {
    const record = this.ensureUser(userId);
    const now = new Date().toISOString();
    const subject: SyllabusSubject = {
      id: id || crypto.randomUUID(),
      userId,
      title,
      examDate: examDate ?? null,
      createdAt: now,
      updatedAt: now,
    };
    record.syllabusSubjects.push(subject);
    return subject;
  }

  updateSyllabusSubject(
    userId: string,
    subjectId: string,
    updates: { title?: string; examDate?: string | null }
  ): SyllabusSubject | null {
    const record = this.ensureUser(userId);
    const subject = record.syllabusSubjects.find((s) => s.id === subjectId && s.userId === userId);
    if (!subject) return null;
    if (updates.title !== undefined) subject.title = updates.title;
    if (updates.examDate !== undefined) subject.examDate = updates.examDate;
    subject.updatedAt = new Date().toISOString();
    return subject;
  }

  deleteSyllabusSubject(userId: string, subjectId: string): boolean {
    const record = this.ensureUser(userId);
    const before = record.syllabusSubjects.length;
    record.syllabusSubjects = record.syllabusSubjects.filter((s) => s.id !== subjectId);
    if (record.syllabusSubjects.length === before) return false;
    record.syllabusUnits = record.syllabusUnits.filter((u) => u.subjectId !== subjectId);
    record.syllabusTopics = record.syllabusTopics.filter((t) => t.subjectId !== subjectId);
    return true;
  }

  createSyllabusUnit(
    userId: string,
    subjectId: string,
    title: string,
    topicTitles: string[] = [],
    id?: string
  ): { unit: SyllabusUnit; topics: SyllabusTopic[] } | null {
    const record = this.ensureUser(userId);
    const subject = record.syllabusSubjects.find((s) => s.id === subjectId && s.userId === userId);
    if (!subject) return null;
    const now = new Date().toISOString();
    const position = record.syllabusUnits.filter((u) => u.subjectId === subjectId).length;
    const unit: SyllabusUnit = {
      id: id || crypto.randomUUID(),
      userId,
      subjectId,
      title,
      position,
      createdAt: now,
      updatedAt: now,
    };
    record.syllabusUnits.push(unit);
    const topics = topicTitles.length > 0 ? this.createSyllabusTopics(userId, unit.id, topicTitles) ?? [] : [];
    return { unit, topics };
  }

  deleteSyllabusUnit(userId: string, unitId: string): boolean {
    const record = this.ensureUser(userId);
    const before = record.syllabusUnits.length;
    record.syllabusUnits = record.syllabusUnits.filter((u) => u.id !== unitId);
    if (record.syllabusUnits.length === before) return false;
    record.syllabusTopics = record.syllabusTopics.filter((t) => t.unitId !== unitId);
    return true;
  }

  createSyllabusTopics(userId: string, unitId: string, titles: string[]): SyllabusTopic[] | null {
    const record = this.ensureUser(userId);
    const unit = record.syllabusUnits.find((u) => u.id === unitId && u.userId === userId);
    if (!unit) return null;
    const startPos = record.syllabusTopics.filter((t) => t.unitId === unitId).length;
    const now = new Date().toISOString();
    const created = titles.map((title, idx) => ({
      id: crypto.randomUUID(),
      userId,
      subjectId: unit.subjectId,
      unitId,
      title,
      status: 'not_started' as SyllabusTopicStatus,
      position: startPos + idx,
      createdAt: now,
      updatedAt: now,
    }));
    record.syllabusTopics.push(...created);
    return created;
  }

  updateSyllabusTopic(
    userId: string,
    topicId: string,
    updates: { title?: string; status?: SyllabusTopicStatus }
  ): SyllabusTopic | null {
    const record = this.ensureUser(userId);
    const topic = record.syllabusTopics.find((t) => t.id === topicId && t.userId === userId);
    if (!topic) return null;
    if (updates.title !== undefined) topic.title = updates.title;
    if (updates.status !== undefined) topic.status = updates.status;
    topic.updatedAt = new Date().toISOString();
    return topic;
  }

  deleteSyllabusTopic(userId: string, topicId: string): boolean {
    const record = this.ensureUser(userId);
    const before = record.syllabusTopics.length;
    record.syllabusTopics = record.syllabusTopics.filter((t) => t.id !== topicId);
    return record.syllabusTopics.length < before;
  }

  protected isGroupMember(groupId: string, userId: string): boolean {
    return (this.studyGroupMembers.get(groupId) ?? []).some((m) => m.userId === userId);
  }

  protected isGroupOwner(groupId: string, userId: string): boolean {
    return (this.studyGroupMembers.get(groupId) ?? []).some(
      (m) => m.userId === userId && m.role === 'owner'
    );
  }

  private formatGroupForUser(group: StudyGroup, userId: string): StudyGroup {
    const members = [...(this.studyGroupMembers.get(group.id) ?? [])];
    const me = members.find((m) => m.userId === userId);
    return {
      ...group,
      members,
      myRole: me?.role ?? (group.ownerId === userId ? 'owner' : 'member'),
    };
  }

  listStudyGroups(userId: string): StudyGroup[] {
    const out: StudyGroup[] = [];
    for (const g of this.studyGroups.values()) {
      if (this.isGroupMember(g.id, userId)) {
        out.push(this.formatGroupForUser(g, userId));
      }
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  createStudyGroup(
    userId: string,
    name: string,
    nextSessionAt: string | null = null
  ): StudyGroup {
    const user = this.ensureUser(userId);
    const id = crypto.randomUUID();
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let inviteCode = '';
    for (let i = 0; i < 8; i += 1) {
      inviteCode += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const now = new Date().toISOString();
    const group: StudyGroup = {
      id,
      ownerId: userId,
      name,
      inviteCode,
      nextSessionAt: nextSessionAt ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.studyGroups.set(id, group);
    this.studyGroupMembers.set(id, [
      {
        id: crypto.randomUUID(),
        groupId: id,
        userId,
        role: 'owner',
        displayName: user.profile.name || 'Student Planner',
        joinedAt: now,
      },
    ]);
    return this.formatGroupForUser(group, userId);
  }

  joinStudyGroupByCode(userId: string, inviteCode: string): StudyGroup | null {
    const normalized = inviteCode.trim().toUpperCase();
    const target = Array.from(this.studyGroups.values()).find(
      (g) => g.inviteCode.toUpperCase() === normalized
    );
    if (!target) return null;

    const user = this.ensureUser(userId);
    const members = this.studyGroupMembers.get(target.id) ?? [];
    if (!members.some((m) => m.userId === userId)) {
      members.push({
        id: crypto.randomUUID(),
        groupId: target.id,
        userId,
        role: 'member',
        displayName: user.profile.name || 'Student Planner',
        joinedAt: new Date().toISOString(),
      });
      this.studyGroupMembers.set(target.id, members);
    }
    return this.formatGroupForUser(target, userId);
  }

  updateStudyGroup(
    userId: string,
    groupId: string,
    updates: { name?: string; nextSessionAt?: string | null }
  ): { group: StudyGroup | null; forbidden?: boolean } {
    const group = this.studyGroups.get(groupId);
    if (!group || !this.isGroupMember(groupId, userId)) return { group: null };
    if (!this.isGroupOwner(groupId, userId)) return { group: null, forbidden: true };
    if (updates.name !== undefined) group.name = updates.name;
    if (updates.nextSessionAt !== undefined) group.nextSessionAt = updates.nextSessionAt;
    group.updatedAt = new Date().toISOString();
    return { group: this.formatGroupForUser(group, userId) };
  }

  leaveStudyGroup(userId: string, groupId: string): { ok: boolean; reason?: string } {
    if (!this.isGroupMember(groupId, userId)) return { ok: false, reason: 'not_found' };
    if (this.isGroupOwner(groupId, userId)) return { ok: false, reason: 'owner_cannot_leave' };
    const members = (this.studyGroupMembers.get(groupId) ?? []).filter((m) => m.userId !== userId);
    this.studyGroupMembers.set(groupId, members);
    return { ok: true };
  }

  deleteStudyGroup(userId: string, groupId: string): boolean {
    if (!this.isGroupOwner(groupId, userId)) return false;
    this.studyGroups.delete(groupId);
    this.studyGroupMembers.delete(groupId);
    this.groupSubjects.delete(groupId);
    this.groupUnits.delete(groupId);
    this.groupTopics.delete(groupId);
    this.groupProgress.delete(groupId);
    this.groupTasks.delete(groupId);
    this.groupNotes.delete(groupId);
    this.groupTimers.delete(groupId);
    this.groupHelp.delete(groupId);
    this.groupTopicHelpers.delete(groupId);
    this.groupActivity.delete(groupId);
    return true;
  }

  private getMemberName(groupId: string, userId: string): string {
    return (
      (this.studyGroupMembers.get(groupId) ?? []).find((m) => m.userId === userId)?.displayName ||
      'Member'
    );
  }

  private pushGroupActivity(groupId: string, userId: string, kind: string, summary: string) {
    const list = this.groupActivity.get(groupId) ?? [];
    list.unshift({
      id: crypto.randomUUID(),
      groupId,
      actorId: userId,
      actorName: this.getMemberName(groupId, userId),
      kind,
      summary: summary.slice(0, 240),
      createdAt: new Date().toISOString(),
    });
    this.groupActivity.set(groupId, list.slice(0, 30));
  }

  getGroupWorkspace(userId: string, groupId: string) {
    const group = this.studyGroups.get(groupId);
    if (!group || !this.isGroupMember(groupId, userId)) return null;
    const timer = this.groupTimers.get(groupId) ?? {
      groupId,
      phase: 'focus' as const,
      status: 'idle' as const,
      durationSec: 1500,
      remainingSec: 1500,
      endAt: null,
      updatedByName: 'Group',
      updatedAt: new Date().toISOString(),
    };
    return {
      group: this.formatGroupForUser(group, userId),
      subjects: [...(this.groupSubjects.get(groupId) ?? [])],
      units: [...(this.groupUnits.get(groupId) ?? [])].sort((a, b) => a.position - b.position),
      topics: [...(this.groupTopics.get(groupId) ?? [])].sort((a, b) => a.position - b.position),
      progress: [...(this.groupProgress.get(groupId) ?? [])],
      tasks: [...(this.groupTasks.get(groupId) ?? [])],
      notes: [...(this.groupNotes.get(groupId) ?? [])],
      timer: { ...timer },
      helpRequests: (this.groupHelp.get(groupId) ?? []).map((h) => ({
        ...h,
        replies: [...(h.replies ?? [])],
      })),
      topicHelpers: [...(this.groupTopicHelpers.get(groupId) ?? [])],
      activity: [...(this.groupActivity.get(groupId) ?? [])],
    };
  }

  createGroupSubject(
    userId: string,
    groupId: string,
    title: string,
    examDate: string | null = null
  ): { subject: GroupSyllabusSubject | null; forbidden?: boolean } {
    if (!this.isGroupMember(groupId, userId)) return { subject: null };
    if (!this.isGroupOwner(groupId, userId)) return { subject: null, forbidden: true };
    const list = this.groupSubjects.get(groupId) ?? [];
    const subject: GroupSyllabusSubject = {
      id: crypto.randomUUID(),
      groupId,
      createdBy: userId,
      title,
      examDate: examDate ?? null,
      createdAt: new Date().toISOString(),
    };
    list.push(subject);
    this.groupSubjects.set(groupId, list);
    return { subject };
  }

  deleteGroupSubject(userId: string, groupId: string, subjectId: string): { ok: boolean; forbidden?: boolean } {
    if (!this.isGroupMember(groupId, userId)) return { ok: false };
    if (!this.isGroupOwner(groupId, userId)) return { ok: false, forbidden: true };
    const list = this.groupSubjects.get(groupId) ?? [];
    const target = list.find((s) => s.id === subjectId);
    if (!target) return { ok: false };
    this.groupSubjects.set(groupId, list.filter((s) => s.id !== subjectId));
    this.groupUnits.set(groupId, (this.groupUnits.get(groupId) ?? []).filter((u) => u.subjectId !== subjectId));
    this.groupTopics.set(groupId, (this.groupTopics.get(groupId) ?? []).filter((t) => t.subjectId !== subjectId));
    return { ok: true };
  }

  createGroupUnit(
    userId: string,
    groupId: string,
    subjectId: string,
    title: string,
    topicTitles: string[] = []
  ): { unit: GroupSyllabusUnit; topics: GroupSyllabusTopic[]; forbidden?: boolean } | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    if (!this.isGroupOwner(groupId, userId)) return { unit: null as unknown as GroupSyllabusUnit, topics: [], forbidden: true };
    const subjects = this.groupSubjects.get(groupId) ?? [];
    if (!subjects.some((s) => s.id === subjectId)) return null;
    const units = this.groupUnits.get(groupId) ?? [];
    const unit: GroupSyllabusUnit = {
      id: crypto.randomUUID(),
      groupId,
      subjectId,
      createdBy: userId,
      title,
      position: units.filter((u) => u.subjectId === subjectId).length,
      createdAt: new Date().toISOString(),
    };
    units.push(unit);
    this.groupUnits.set(groupId, units);
    const topics =
      topicTitles.length > 0 ? this.createGroupTopics(userId, groupId, unit.id, topicTitles).topics ?? [] : [];
    return { unit, topics };
  }

  deleteGroupUnit(userId: string, groupId: string, unitId: string): { ok: boolean; forbidden?: boolean } {
    if (!this.isGroupMember(groupId, userId)) return { ok: false };
    if (!this.isGroupOwner(groupId, userId)) return { ok: false, forbidden: true };
    const units = this.groupUnits.get(groupId) ?? [];
    const target = units.find((u) => u.id === unitId);
    if (!target) return { ok: false };
    this.groupUnits.set(groupId, units.filter((u) => u.id !== unitId));
    this.groupTopics.set(groupId, (this.groupTopics.get(groupId) ?? []).filter((t) => t.unitId !== unitId));
    return { ok: true };
  }

  createGroupTopics(
    userId: string,
    groupId: string,
    unitId: string,
    titles: string[]
  ): { topics: GroupSyllabusTopic[] | null; forbidden?: boolean } {
    if (!this.isGroupMember(groupId, userId)) return { topics: null };
    if (!this.isGroupOwner(groupId, userId)) return { topics: null, forbidden: true };
    const unit = (this.groupUnits.get(groupId) ?? []).find((u) => u.id === unitId);
    if (!unit) return { topics: null };
    const existing = this.groupTopics.get(groupId) ?? [];
    const startPos = existing.filter((t) => t.unitId === unitId).length;
    const now = new Date().toISOString();
    const created: GroupSyllabusTopic[] = titles.map((title, idx) => ({
      id: crypto.randomUUID(),
      groupId,
      subjectId: unit.subjectId,
      unitId,
      createdBy: userId,
      title,
      position: startPos + idx,
      createdAt: now,
    }));
    existing.push(...created);
    this.groupTopics.set(groupId, existing);
    return { topics: created };
  }

  upsertGroupTopicProgress(
    userId: string,
    groupId: string,
    topicId: string,
    status: SyllabusTopicStatus
  ): GroupTopicProgress | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    const topic = (this.groupTopics.get(groupId) ?? []).find((t) => t.id === topicId);
    if (!topic) return null;
    const list = this.groupProgress.get(groupId) ?? [];
    const now = new Date().toISOString();
    const existing = list.find((p) => p.topicId === topicId && p.userId === userId);
    if (existing) {
      existing.status = status;
      existing.updatedAt = now;
      return existing;
    }
    const created: GroupTopicProgress = {
      id: crypto.randomUUID(),
      groupId,
      topicId,
      userId,
      status,
      updatedAt: now,
    };
    list.push(created);
    this.groupProgress.set(groupId, list);
    this.pushGroupActivity(
      groupId,
      userId,
      'progress',
      `${this.getMemberName(groupId, userId)} marked "${topic.title}" ${status.replace('_', ' ')}`
    );
    return created;
  }

  createGroupTask(userId: string, groupId: string, title: string): GroupTask | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    const authorName = this.getMemberName(groupId, userId);
    const task: GroupTask = {
      id: crypto.randomUUID(),
      groupId,
      createdBy: userId,
      authorName,
      title,
      done: false,
      createdAt: new Date().toISOString(),
    };
    const list = this.groupTasks.get(groupId) ?? [];
    list.unshift(task);
    this.groupTasks.set(groupId, list);
    this.pushGroupActivity(groupId, userId, 'task', `${authorName} added task "${title}"`);
    return task;
  }

  toggleGroupTask(userId: string, groupId: string, taskId: string, done: boolean): GroupTask | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    const task = (this.groupTasks.get(groupId) ?? []).find((t) => t.id === taskId);
    if (!task) return null;
    task.done = done;
    if (done) {
      this.pushGroupActivity(
        groupId,
        userId,
        'task',
        `${this.getMemberName(groupId, userId)} finished "${task.title}"`
      );
    }
    return task;
  }

  deleteGroupTask(userId: string, groupId: string, taskId: string): boolean {
    if (!this.isGroupMember(groupId, userId)) return false;
    const list = this.groupTasks.get(groupId) ?? [];
    const target = list.find((t) => t.id === taskId);
    if (!target) return false;
    if (target.createdBy !== userId && !this.isGroupOwner(groupId, userId)) return false;
    this.groupTasks.set(groupId, list.filter((t) => t.id !== taskId));
    return true;
  }

  createGroupNote(
    userId: string,
    groupId: string,
    title: string,
    body: string,
    linkUrl: string | null
  ): GroupNote | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    const authorName = this.getMemberName(groupId, userId);
    const note: GroupNote = {
      id: crypto.randomUUID(),
      groupId,
      createdBy: userId,
      authorName,
      title,
      body,
      linkUrl: linkUrl || null,
      createdAt: new Date().toISOString(),
    };
    const list = this.groupNotes.get(groupId) ?? [];
    list.unshift(note);
    this.groupNotes.set(groupId, list);
    this.pushGroupActivity(groupId, userId, 'note', `${authorName} shared "${title}"`);
    return note;
  }

  deleteGroupNote(userId: string, groupId: string, noteId: string): boolean {
    if (!this.isGroupMember(groupId, userId)) return false;
    const list = this.groupNotes.get(groupId) ?? [];
    const target = list.find((n) => n.id === noteId);
    if (!target) return false;
    if (target.createdBy !== userId && !this.isGroupOwner(groupId, userId)) return false;
    this.groupNotes.set(groupId, list.filter((n) => n.id !== noteId));
    return true;
  }

  updateGroupTimer(
    userId: string,
    groupId: string,
    input: {
      action: 'start' | 'pause' | 'resume' | 'reset' | 'setDuration';
      phase?: 'focus' | 'shortBreak';
      durationSec?: number;
    }
  ): GroupTimerState | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    const actorName = this.getMemberName(groupId, userId);
    const prev = this.groupTimers.get(groupId);
    const curPhase = prev?.phase ?? 'focus';
    const curDur = prev?.durationSec ?? 1500;
    const curRemaining =
      prev?.status === 'running' && prev.endAt
        ? Math.max(0, Math.ceil((Date.parse(prev.endAt) - Date.now()) / 1000))
        : prev?.remainingSec ?? curDur;

    const nextPhase = input.phase ?? curPhase;
    const nextDur =
      input.durationSec ?? (input.phase ? (input.phase === 'shortBreak' ? 300 : 1500) : curDur);

    let nextStatus: 'idle' | 'running' | 'paused' = 'idle';
    let nextRemaining = nextDur;
    let nextEndAt: string | null = null;

    if (input.action === 'start') {
      nextStatus = 'running';
      nextRemaining = nextDur;
      nextEndAt = new Date(Date.now() + nextDur * 1000).toISOString();
      this.pushGroupActivity(
        groupId,
        userId,
        'timer',
        `${actorName} started ${nextPhase === 'shortBreak' ? 'group break' : 'group focus'}`
      );
    } else if (input.action === 'pause') {
      nextStatus = 'paused';
      nextRemaining = curRemaining;
      nextEndAt = null;
    } else if (input.action === 'resume') {
      nextStatus = 'running';
      nextRemaining = curRemaining > 0 ? curRemaining : nextDur;
      nextEndAt = new Date(Date.now() + nextRemaining * 1000).toISOString();
    }

    const updated: GroupTimerState = {
      groupId,
      phase: nextPhase,
      status: nextStatus,
      durationSec: nextDur,
      remainingSec: nextRemaining,
      endAt: nextEndAt,
      updatedByName: actorName,
      updatedAt: new Date().toISOString(),
    };
    this.groupTimers.set(groupId, updated);
    return updated;
  }

  createGroupHelp(userId: string, groupId: string, topicId: string, note: string): GroupTopicHelp | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    const topic = (this.groupTopics.get(groupId) ?? []).find((t) => t.id === topicId);
    if (!topic) return null;
    const requesterName = this.getMemberName(groupId, userId);
    const help: GroupTopicHelp = {
      id: crypto.randomUUID(),
      groupId,
      topicId,
      userId,
      requesterName,
      note,
      resolved: false,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    const list = this.groupHelp.get(groupId) ?? [];
    list.unshift(help);
    this.groupHelp.set(groupId, list);
    this.pushGroupActivity(groupId, userId, 'help', `${requesterName} is stuck on "${topic.title}"`);
    return help;
  }

  createGroupHelpReply(
    userId: string,
    groupId: string,
    helpId: string,
    message: string
  ): GroupHelpReply | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    const help = (this.groupHelp.get(groupId) ?? []).find((h) => h.id === helpId);
    if (!help) return null;
    const authorName = this.getMemberName(groupId, userId);
    const reply: GroupHelpReply = {
      id: crypto.randomUUID(),
      helpId,
      userId,
      authorName,
      message,
      createdAt: new Date().toISOString(),
    };
    help.replies = [...(help.replies ?? []), reply];
    this.pushGroupActivity(groupId, userId, 'help', `${authorName} offered help`);
    return reply;
  }

  resolveGroupHelp(userId: string, groupId: string, helpId: string, resolved: boolean): boolean {
    if (!this.isGroupMember(groupId, userId)) return false;
    const help = (this.groupHelp.get(groupId) ?? []).find((h) => h.id === helpId);
    if (!help) return false;
    if (help.userId !== userId && !this.isGroupOwner(groupId, userId)) return false;
    help.resolved = resolved;
    return true;
  }

  removeGroupMember(
    actorUserId: string,
    groupId: string,
    targetUserId: string
  ): { ok: boolean; reason?: 'not_found' | 'forbidden' | 'cannot_remove_owner' } {
    if (!this.isGroupMember(groupId, actorUserId)) return { ok: false, reason: 'not_found' };
    if (!this.isGroupOwner(groupId, actorUserId)) return { ok: false, reason: 'forbidden' };
    if (actorUserId === targetUserId) return { ok: false, reason: 'cannot_remove_owner' };

    const members = this.studyGroupMembers.get(groupId) ?? [];
    const target = members.find((m) => m.userId === targetUserId);
    if (!target) return { ok: false, reason: 'not_found' };

    this.studyGroupMembers.set(
      groupId,
      members.filter((m) => m.userId !== targetUserId)
    );
    this.pushGroupActivity(
      groupId,
      actorUserId,
      'member',
      `${this.getMemberName(groupId, actorUserId)} removed ${target.displayName}`
    );
    return { ok: true };
  }

  toggleGroupTopicHelper(
    userId: string,
    groupId: string,
    topicId: string,
    canHelp: boolean,
    note = ''
  ): { active: boolean; helper?: GroupTopicHelper } | null {
    if (!this.isGroupMember(groupId, userId)) return null;
    const topic = (this.groupTopics.get(groupId) ?? []).find((t) => t.id === topicId);
    if (!topic) return null;

    const list = this.groupTopicHelpers.get(groupId) ?? [];
    if (!canHelp) {
      this.groupTopicHelpers.set(
        groupId,
        list.filter((h) => !(h.topicId === topicId && h.userId === userId))
      );
      return { active: false };
    }

    const helperName = this.getMemberName(groupId, userId);
    const existing = list.find((h) => h.topicId === topicId && h.userId === userId);
    if (existing) {
      existing.note = note;
      existing.helperName = helperName;
      return { active: true, helper: existing };
    }
    const created: GroupTopicHelper = {
      id: crypto.randomUUID(),
      groupId,
      topicId,
      userId,
      helperName,
      note,
      createdAt: new Date().toISOString(),
    };
    list.push(created);
    this.groupTopicHelpers.set(groupId, list);
    this.pushGroupActivity(
      groupId,
      userId,
      'help',
      `${helperName} offered to teach "${topic.title}"`
    );
    return { active: true, helper: created };
  }
}

export const rewindRepo = new RewindRepository();
