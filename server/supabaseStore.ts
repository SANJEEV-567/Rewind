import { SupabaseClient } from '@supabase/supabase-js';
import {
  applyAutoUrgency,
  applyMidnightCarryOver,
  calculateDailyScore,
  calculateForgivingStreak,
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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function asUuidOrUndefined(id?: string | null): string | undefined {
  return id && UUID_REGEX.test(id) ? id : undefined;
}

function mapProfile(row: Record<string, unknown>, email?: string): UserProfile {
  return {
    id: String(row.id),
    name: String(row.name || 'Student Planner'),
    email: email || undefined,
    timezone: String(row.timezone || 'Asia/Kolkata'),
    theme: row.theme === 'dark' ? 'dark' : 'light',
    createdAt: String(row.created_at || new Date().toISOString()),
    pushEnabled: Boolean(row.push_enabled ?? false),
    analyticsConsent: Boolean(row.analytics_consent ?? false),
    onboardingCompleted: Boolean(row.onboarding_completed ?? false),
    primaryGoal: (['study', 'fitness', 'work', 'mix'].includes(String(row.primary_goal))
      ? String(row.primary_goal)
      : 'study') as UserProfile['primaryGoal'],
    reviewReminderTime: String(row.review_reminder_time || '21:30'),
    dailyAvailableHours: Number(row.daily_available_hours ?? 6),
    quietHoursStart: String(row.quiet_hours_start || '22:30'),
    quietHoursEnd: String(row.quiet_hours_end || '07:00'),
    top3TaskIds: Array.isArray(row.top3_task_ids) ? (row.top3_task_ids as string[]) : [],
    pomodoroFocusMin: Number(row.pomodoro_focus_min ?? 25),
    pomodoroShortBreakMin: Number(row.pomodoro_short_break_min ?? 5),
    pomodoroLongBreakMin: Number(row.pomodoro_long_break_min ?? 15),
    pomodoroSessionsBeforeLong: Number(row.pomodoro_sessions_before_long ?? 4),
    pomodoroAutoStartBreaks: Boolean(row.pomodoro_auto_start_breaks ?? false),
    pomodoroAutoStartNext: Boolean(row.pomodoro_auto_start_next ?? false),
    pomodoroSoundEnabled: Boolean(row.pomodoro_sound_enabled ?? true),
    pomodoroSoundVolume: Number(row.pomodoro_sound_volume ?? 70),
    activeTimerSession: (row.active_timer_session as TimerSessionSnapshot | null) ?? null,
  };
}

function mapTask(row: Record<string, unknown>): Task {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    notes: String(row.notes ?? ''),
    urgent: Boolean(row.urgent),
    important: Boolean(row.important),
    quadrant: String(row.quadrant) as Quadrant,
    dueAt: row.due_at ? String(row.due_at) : null,
    estimateMin: Number(row.estimate_min ?? 25),
    status: String(row.status) as Task['status'],
    carriedCount: Number(row.carried_count ?? 0),
    completedAt: row.completed_at ? String(row.completed_at) : null,
    createdAt: String(row.created_at),
    plannedStart: row.planned_start ? String(row.planned_start) : null,
    goalId: row.goal_id ? String(row.goal_id) : null,
    category: row.category ? (String(row.category) as TaskCategory) : undefined,
  };
}

function mapHabit(row: Record<string, unknown>): Habit {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    targetPerDay: Number(row.target_per_day ?? 1),
    createdAt: String(row.created_at),
  };
}

function mapHabitLog(row: Record<string, unknown>): HabitLog {
  return {
    id: String(row.id),
    habitId: String(row.habit_id),
    userId: String(row.user_id),
    date: String(row.date),
    value: Number(row.value ?? 0),
  };
}

function mapSleepLog(row: Record<string, unknown>): SleepLog {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    date: String(row.date),
    bedtime: String(row.bedtime || '23:00'),
    hours: Number(row.hours ?? 7),
  };
}

function mapGoal(row: Record<string, unknown>): Goal {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    category: String(row.category) as GoalCategory,
    weeklyTargetHours: Number(row.weekly_target_hours ?? 3),
    createdAt: String(row.created_at),
  };
}

function mapTimeLog(row: Record<string, unknown>): TimeLog {
  return {
    id: String(row.id),
    taskId: String(row.task_id),
    userId: String(row.user_id),
    startedAt: String(row.started_at),
    endedAt: String(row.ended_at),
    distractedCount: Number(row.distracted_count ?? 0),
  };
}

function mapReview(row: Record<string, unknown>): Review {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    date: String(row.date),
    mood: Number(row.mood ?? 3),
    energy: Number(row.energy ?? 3),
    wentWell: String(row.went_well ?? ''),
    didnt: String(row.didnt ?? ''),
    fix: String(row.fix ?? ''),
    q2WatchTaskId: row.q2_watch_task_id ? String(row.q2_watch_task_id) : null,
    createdAt: String(row.created_at),
  };
}

async function ensureProfile(
  client: SupabaseClient,
  userId: string,
  email?: string,
  name?: string
): Promise<{ profile: UserProfile; lastCarryOverDate: string | null }> {
  const { data: existing, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (existing) {
    return {
      profile: mapProfile(existing, email),
      lastCarryOverDate: existing.last_carryover_date ? String(existing.last_carryover_date) : null,
    };
  }

  const { data: created, error: insertError } = await client
    .from('profiles')
    .upsert(
      {
        id: userId,
        name: name || email?.split('@')[0] || 'Student Planner',
        timezone: 'Asia/Kolkata',
        theme: 'light',
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (insertError) throw new Error(insertError.message);
  return {
    profile: mapProfile(created, email),
    lastCarryOverDate: created.last_carryover_date ? String(created.last_carryover_date) : null,
  };
}

export async function getSupabaseWorkspace(
  client: SupabaseClient,
  userId: string,
  email?: string,
  name?: string
) {
  const { profile, lastCarryOverDate } = await ensureProfile(client, userId, email, name);

  const [
    tasksRes,
    habitsRes,
    habitLogsRes,
    sleepLogsRes,
    goalsRes,
    timeLogsRes,
    reviewsRes,
    reportsRes,
  ] = await Promise.all([
    client.from('tasks').select('*').eq('user_id', userId).neq('status', 'deleted').order('created_at', { ascending: false }),
    client.from('habits').select('*').eq('user_id', userId).eq('archived', false).order('created_at', { ascending: true }),
    client.from('habit_logs').select('*').eq('user_id', userId),
    client.from('sleep_logs').select('*').eq('user_id', userId).order('date', { ascending: false }),
    client.from('goals').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    client.from('time_logs').select('*').eq('user_id', userId).order('started_at', { ascending: false }),
    client.from('reviews').select('*').eq('user_id', userId).order('date', { ascending: false }),
    client.from('weekly_reports').select('*').eq('user_id', userId).order('week_start', { ascending: false }).limit(1),
  ]);

  for (const res of [tasksRes, habitsRes, habitLogsRes, sleepLogsRes, goalsRes, timeLogsRes, reviewsRes, reportsRes]) {
    if (res.error) throw new Error(res.error.message);
  }

  let tasks = (tasksRes.data ?? []).map(mapTask);
  const habits = (habitsRes.data ?? []).map(mapHabit);
  const habitLogs = (habitLogsRes.data ?? []).map(mapHabitLog);
  const sleepLogs = (sleepLogsRes.data ?? []).map(mapSleepLog);
  const goals = (goalsRes.data ?? []).map(mapGoal);
  const timeLogs = (timeLogsRes.data ?? []).map(mapTimeLog);
  const reviews = (reviewsRes.data ?? []).map(mapReview);

  const now = new Date();
  const tzDateKey = getDateKeyInTimezone(now, profile.timezone);
  if (lastCarryOverDate !== tzDateKey) {
    const carriedTasks = applyMidnightCarryOver(tasks, now);
    const updates = carriedTasks.filter((t, i) => {
      const prev = tasks[i];
      return prev && (prev.status !== t.status || prev.carriedCount !== t.carriedCount || prev.dueAt !== t.dueAt || prev.urgent !== t.urgent);
    });
    for (const u of updates) {
      await client
        .from('tasks')
        .update({ status: u.status, carried_count: u.carriedCount, due_at: u.dueAt, urgent: u.urgent })
        .eq('id', u.id)
        .eq('user_id', userId);
    }
    await client.from('profiles').update({ last_carryover_date: tzDateKey }).eq('id', userId);
    tasks = carriedTasks;
  } else {
    tasks = applyAutoUrgency(tasks, now);
  }

  const dailyScore = calculateDailyScore({ tasks, habits, habitLogs, reviews, dateKey: tzDateKey });
  const weeklyReport = computeWeeklyReport({ tasks, habits, habitLogs, reviews, timeLogs, now });
  const latestReport = reportsRes.data?.[0];
  const cachedWeeklyInsight =
    latestReport && String(latestReport.week_start) === weeklyReport.weekStart && latestReport.insight_text
      ? { weekStart: weeklyReport.weekStart, insightText: String(latestReport.insight_text) }
      : null;

  return {
    profile,
    tasks,
    habits: habits.map((h) => ({ ...h, streak: calculateForgivingStreak(h, habitLogs) })),
    habitLogs,
    sleepLogs,
    goals,
    timeLogs,
    reviews,
    dailyScore,
    weeklyReport,
    cachedWeeklyInsight,
  };
}

export async function listSupabaseTasks(
  client: SupabaseClient,
  userId: string,
  filters?: { quadrant?: Quadrant; date?: string }
): Promise<Task[]> {
  let q = client.from('tasks').select('*').eq('user_id', userId).neq('status', 'deleted').order('created_at', { ascending: false });
  if (filters?.quadrant) q = q.eq('quadrant', filters.quadrant);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  let tasks = applyAutoUrgency((data ?? []).map(mapTask), new Date());
  if (filters?.date) {
    tasks = tasks.filter((t) => !t.dueAt || t.dueAt.startsWith(filters.date!));
  }
  return tasks;
}

export async function createSupabaseTask(
  client: SupabaseClient,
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
): Promise<Task> {
  await ensureProfile(client, userId);
  const uuid = asUuidOrUndefined(input.id);
  if (uuid) {
    const { data: existing } = await client
      .from('tasks')
      .select('*')
      .eq('id', uuid)
      .eq('user_id', userId)
      .maybeSingle();
    if (existing) return applyAutoUrgency([mapTask(existing)], new Date())[0];
  }

  const row: Record<string, unknown> = {
    user_id: userId,
    title: input.title,
    notes: input.notes ?? '',
    urgent: input.urgent,
    important: input.important,
    due_at: input.dueAt ?? null,
    estimate_min: input.estimateMin ?? 25,
    status: 'todo',
    planned_start: input.plannedStart ?? null,
    goal_id: asUuidOrUndefined(input.goalId) ?? null,
    category: input.category ?? null,
  };
  if (uuid) row.id = uuid;

  const { data, error } = await client.from('tasks').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return applyAutoUrgency([mapTask(data)], new Date())[0];
}

export async function updateSupabaseTask(
  client: SupabaseClient,
  userId: string,
  taskId: string,
  updates: Partial<{
    title: string;
    notes: string;
    urgent: boolean;
    important: boolean;
    dueAt: string | null;
    estimateMin: number;
    status: Task['status'];
    plannedStart: string | null;
    goalId: string | null;
    category: TaskCategory;
  }>
): Promise<Task | null> {
  const { data: current } = await client
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!current) return null;

  const patch: Record<string, unknown> = {};
  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.notes !== undefined) patch.notes = updates.notes;
  if (updates.urgent !== undefined) patch.urgent = updates.urgent;
  if (updates.important !== undefined) patch.important = updates.important;
  if (updates.dueAt !== undefined) patch.due_at = updates.dueAt;
  if (updates.estimateMin !== undefined) patch.estimate_min = updates.estimateMin;
  if (updates.plannedStart !== undefined) patch.planned_start = updates.plannedStart;
  if (updates.goalId !== undefined) patch.goal_id = asUuidOrUndefined(updates.goalId) ?? null;
  if (updates.category !== undefined) patch.category = updates.category;
  if (updates.status !== undefined) {
    patch.status = updates.status;
    patch.completed_at =
      updates.status === 'done'
        ? current.completed_at || new Date().toISOString()
        : updates.status === 'todo'
          ? null
          : current.completed_at;
  }

  const { data, error } = await client
    .from('tasks')
    .update(patch)
    .eq('id', taskId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? applyAutoUrgency([mapTask(data)], new Date())[0] : null;
}

export async function moveSupabaseTaskQuadrant(
  client: SupabaseClient,
  userId: string,
  taskId: string,
  quadrant: Quadrant
): Promise<Task | null> {
  const meta = QUADRANT_META[quadrant];
  const { data, error } = await client
    .from('tasks')
    .update({ urgent: meta.urgent, important: meta.important })
    .eq('id', taskId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...mapTask(data), autoUrgent: false } : null;
}

export async function deleteSupabaseTask(client: SupabaseClient, userId: string, taskId: string): Promise<boolean> {
  const { data, error } = await client
    .from('tasks')
    .update({ status: 'deleted' })
    .eq('id', taskId)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function bulkCarryOverSupabaseUser(client: SupabaseClient, userId: string): Promise<Task[]> {
  const { profile } = await ensureProfile(client, userId);
  const { data, error } = await client
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .neq('status', 'deleted');
  if (error) throw new Error(error.message);
  const current = (data ?? []).map(mapTask);
  const carried = applyMidnightCarryOver(current, new Date());
  for (let i = 0; i < carried.length; i += 1) {
    const u = carried[i];
    const p = current[i];
    if (p && (p.status !== u.status || p.carriedCount !== u.carriedCount || p.dueAt !== u.dueAt || p.urgent !== u.urgent)) {
      await client
        .from('tasks')
        .update({ status: u.status, carried_count: u.carriedCount, due_at: u.dueAt, urgent: u.urgent })
        .eq('id', u.id)
        .eq('user_id', userId);
    }
  }
  await client
    .from('profiles')
    .update({ last_carryover_date: getDateKeyInTimezone(new Date(), profile.timezone) })
    .eq('id', userId);
  return carried;
}

export async function createSupabaseHabit(
  client: SupabaseClient,
  userId: string,
  name: string,
  targetPerDay: number,
  id?: string
): Promise<Habit> {
  await ensureProfile(client, userId);
  const uuid = asUuidOrUndefined(id);
  if (uuid) {
    const { data: existing } = await client.from('habits').select('*').eq('id', uuid).eq('user_id', userId).maybeSingle();
    if (existing) return mapHabit(existing);
  }
  const row: Record<string, unknown> = { user_id: userId, name, target_per_day: targetPerDay };
  if (uuid) row.id = uuid;
  const { data, error } = await client.from('habits').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return mapHabit(data);
}

export async function deleteSupabaseHabit(client: SupabaseClient, userId: string, habitId: string): Promise<boolean> {
  const { data, error } = await client
    .from('habits')
    .delete()
    .eq('id', habitId)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function logSupabaseHabit(
  client: SupabaseClient,
  userId: string,
  habitId: string,
  date: string,
  value: number
): Promise<HabitLog | null> {
  const { data: parentHabit } = await client
    .from('habits')
    .select('id')
    .eq('id', habitId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!parentHabit) return null;

  const { data, error } = await client
    .from('habit_logs')
    .upsert({ habit_id: habitId, user_id: userId, date, value }, { onConflict: 'habit_id,date' })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapHabitLog(data);
}

export async function upsertSupabaseSleepLog(
  client: SupabaseClient,
  userId: string,
  date: string,
  bedtime: string,
  hours: number
): Promise<SleepLog> {
  await ensureProfile(client, userId);
  const { data, error } = await client
    .from('sleep_logs')
    .upsert({ user_id: userId, date, bedtime, hours }, { onConflict: 'user_id,date' })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapSleepLog(data);
}

export async function createSupabaseGoal(
  client: SupabaseClient,
  userId: string,
  title: string,
  category: GoalCategory,
  weeklyTargetHours: number,
  id?: string
): Promise<Goal> {
  await ensureProfile(client, userId);
  const uuid = asUuidOrUndefined(id);
  if (uuid) {
    const { data: existing } = await client.from('goals').select('*').eq('id', uuid).eq('user_id', userId).maybeSingle();
    if (existing) return mapGoal(existing);
  }
  const row: Record<string, unknown> = { user_id: userId, title, category, weekly_target_hours: weeklyTargetHours };
  if (uuid) row.id = uuid;
  const { data, error } = await client.from('goals').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return mapGoal(data);
}

export async function deleteSupabaseGoal(client: SupabaseClient, userId: string, goalId: string): Promise<boolean> {
  const { data, error } = await client.from('goals').delete().eq('id', goalId).eq('user_id', userId).select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function logSupabaseTimeSession(
  client: SupabaseClient,
  userId: string,
  taskId: string,
  startedAt: string,
  endedAt: string,
  distractedCount = 0,
  id?: string
): Promise<TimeLog | null> {
  const { data: parentTask } = await client
    .from('tasks')
    .select('id')
    .eq('id', taskId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!parentTask) return null;

  const uuid = asUuidOrUndefined(id);
  if (uuid) {
    const { data: existing } = await client.from('time_logs').select('*').eq('id', uuid).eq('user_id', userId).maybeSingle();
    if (existing) return mapTimeLog(existing);
  }

  const row: Record<string, unknown> = {
    task_id: taskId,
    user_id: userId,
    started_at: startedAt,
    ended_at: endedAt,
    distracted_count: distractedCount,
  };
  if (uuid) row.id = uuid;

  const { data, error } = await client.from('time_logs').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return mapTimeLog(data);
}

export async function upsertSupabaseReview(
  client: SupabaseClient,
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
): Promise<{ review: Review; tasks: Task[] }> {
  await ensureProfile(client, userId);
  const { data, error } = await client
    .from('reviews')
    .upsert(
      {
        user_id: userId,
        date: input.date,
        mood: input.mood,
        energy: input.energy,
        went_well: input.wentWell,
        didnt: input.didnt,
        fix: input.fix,
        q2_watch_task_id: asUuidOrUndefined(input.q2WatchTaskId) ?? null,
      },
      { onConflict: 'user_id,date' }
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  const tasks = await bulkCarryOverSupabaseUser(client, userId);
  return { review: mapReview(data), tasks };
}

export async function updateSupabaseSettings(
  client: SupabaseClient,
  userId: string,
  updates: Partial<{
    name: string;
    timezone: string;
    theme: 'light' | 'dark';
    analyticsConsent: boolean;
    onboardingCompleted: boolean;
    primaryGoal: 'study' | 'fitness' | 'work' | 'mix';
    reviewReminderTime: string;
    dailyAvailableHours: number;
    quietHoursStart: string;
    quietHoursEnd: string;
    top3TaskIds: string[];
    pomodoroFocusMin: number;
    pomodoroShortBreakMin: number;
    pomodoroLongBreakMin: number;
    pomodoroSessionsBeforeLong: number;
    pomodoroAutoStartBreaks: boolean;
    pomodoroAutoStartNext: boolean;
    pomodoroSoundEnabled: boolean;
    pomodoroSoundVolume: number;
    activeTimerSession: TimerSessionSnapshot | null;
    pushSubscription: { endpoint: string; keys: Record<string, string> };
  }>,
  email?: string
): Promise<UserProfile> {
  await ensureProfile(client, userId, email);
  const patch: Record<string, unknown> = {};
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.timezone !== undefined) patch.timezone = updates.timezone;
  if (updates.theme !== undefined) patch.theme = updates.theme;
  if (updates.analyticsConsent !== undefined) patch.analytics_consent = updates.analyticsConsent;
  if (updates.onboardingCompleted !== undefined) patch.onboarding_completed = updates.onboardingCompleted;
  if (updates.primaryGoal !== undefined) patch.primary_goal = updates.primaryGoal;
  if (updates.reviewReminderTime !== undefined) patch.review_reminder_time = updates.reviewReminderTime;
  if (updates.dailyAvailableHours !== undefined) patch.daily_available_hours = updates.dailyAvailableHours;
  if (updates.quietHoursStart !== undefined) patch.quiet_hours_start = updates.quietHoursStart;
  if (updates.quietHoursEnd !== undefined) patch.quiet_hours_end = updates.quietHoursEnd;
  if (updates.top3TaskIds !== undefined) patch.top3_task_ids = updates.top3TaskIds;
  if (updates.pomodoroFocusMin !== undefined) patch.pomodoro_focus_min = updates.pomodoroFocusMin;
  if (updates.pomodoroShortBreakMin !== undefined) patch.pomodoro_short_break_min = updates.pomodoroShortBreakMin;
  if (updates.pomodoroLongBreakMin !== undefined) patch.pomodoro_long_break_min = updates.pomodoroLongBreakMin;
  if (updates.pomodoroSessionsBeforeLong !== undefined) patch.pomodoro_sessions_before_long = updates.pomodoroSessionsBeforeLong;
  if (updates.pomodoroAutoStartBreaks !== undefined) patch.pomodoro_auto_start_breaks = updates.pomodoroAutoStartBreaks;
  if (updates.pomodoroAutoStartNext !== undefined) patch.pomodoro_auto_start_next = updates.pomodoroAutoStartNext;
  if (updates.pomodoroSoundEnabled !== undefined) patch.pomodoro_sound_enabled = updates.pomodoroSoundEnabled;
  if (updates.pomodoroSoundVolume !== undefined) patch.pomodoro_sound_volume = updates.pomodoroSoundVolume;
  if (updates.activeTimerSession !== undefined) patch.active_timer_session = updates.activeTimerSession;

  if (updates.pushSubscription) {
    await client.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: updates.pushSubscription.endpoint,
        keys: updates.pushSubscription.keys,
      },
      { onConflict: 'user_id,endpoint' }
    );
  }

  if (Object.keys(patch).length > 0) {
    const { data, error } = await client
      .from('profiles')
      .update(patch)
      .eq('id', userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapProfile(data, email);
  }

  const { data, error } = await client.from('profiles').select('*').eq('id', userId).single();
  if (error) throw new Error(error.message);
  return mapProfile(data, email);
}

export async function submitSupabaseFeedback(
  client: SupabaseClient,
  userId: string,
  input: { category: 'bug' | 'feedback' | 'feature'; message: string; page: string; viewport: string }
): Promise<{ id: string }> {
  await ensureProfile(client, userId);
  const { data, error } = await client
    .from('feedback')
    .insert({ user_id: userId, ...input })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return { id: String(data.id) };
}

export async function saveSupabaseWeeklyInsight(
  client: SupabaseClient,
  userId: string,
  weekStart: string,
  insightText: string,
  quadrantPct: Record<Quadrant, number>,
  completionRate: number
): Promise<void> {
  await client.from('weekly_reports').upsert(
    {
      user_id: userId,
      week_start: weekStart,
      quadrant_pct: quadrantPct,
      completion_rate: completionRate,
      insight_text: insightText,
    },
    { onConflict: 'user_id,week_start' }
  );
}

export async function importLocalToSupabaseWorkspace(
  client: SupabaseClient,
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
  },
  email?: string
) {
  const existing = await getSupabaseWorkspace(client, userId, email);
  const existingTaskTitles = new Set(existing.tasks.map((t) => t.title.trim().toLowerCase()));
  const existingHabitNames = new Set(existing.habits.map((h) => h.name.trim().toLowerCase()));

  for (const item of payload.tasks ?? []) {
    if (!existingTaskTitles.has(item.title.trim().toLowerCase())) {
      await createSupabaseTask(client, userId, item);
      existingTaskTitles.add(item.title.trim().toLowerCase());
    }
  }
  for (const h of payload.habits ?? []) {
    if (!existingHabitNames.has(h.name.trim().toLowerCase())) {
      await createSupabaseHabit(client, userId, h.name, h.targetPerDay ?? 1, h.id);
      existingHabitNames.add(h.name.trim().toLowerCase());
    }
  }
  if (payload.pomodoroSettings || payload.activeTimerSession !== undefined) {
    await updateSupabaseSettings(
      client,
      userId,
      {
        ...(payload.pomodoroSettings ?? {}),
        ...(payload.activeTimerSession !== undefined
          ? { activeTimerSession: payload.activeTimerSession }
          : {}),
      },
      email
    );
  }
  return getSupabaseWorkspace(client, userId, email);
}

export async function exportSupabaseUserData(client: SupabaseClient, userId: string, email?: string) {
  const ws = await getSupabaseWorkspace(client, userId, email);
  return {
    exportedAt: new Date().toISOString(),
    profile: ws.profile,
    tasks: ws.tasks,
    habits: ws.habits,
    habitLogs: ws.habitLogs,
    sleepLogs: ws.sleepLogs,
    goals: ws.goals,
    timeLogs: ws.timeLogs,
    reviews: ws.reviews,
    generatedDay: toDateKey(new Date()),
  };
}
