import { SupabaseClient } from '@supabase/supabase-js';
import {
  addDaysToDateKey,
  applyAutoUrgency,
  applyMidnightCarryOver,
  calculateDailyScore,
  calculateForgivingStreak,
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
    repeatId: row.repeat_id ? String(row.repeat_id) : null,
    occurrenceDate: row.occurrence_date ? String(row.occurrence_date) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapTaskRepeat(row: Record<string, unknown>): TaskRepeat {
  const daysRaw = Array.isArray(row.days_of_week) ? row.days_of_week : [];
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    notes: String(row.notes ?? ''),
    urgent: Boolean(row.urgent),
    important: Boolean(row.important),
    estimateMin: Number(row.estimate_min ?? 25),
    timeOfDay: row.time_of_day ? String(row.time_of_day).slice(0, 5) : null,
    frequency: String(row.frequency) as RepeatFrequency,
    daysOfWeek: daysRaw.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    startDate: String(row.start_date),
    endDate: row.end_date ? String(row.end_date) : null,
    paused: Boolean(row.paused ?? false),
    timezone: String(row.timezone || 'Asia/Kolkata'),
    goalId: row.goal_id ? String(row.goal_id) : null,
    createdAt: String(row.created_at),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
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
    repeatsRes,
    habitsRes,
    habitLogsRes,
    sleepLogsRes,
    goalsRes,
    timeLogsRes,
    reviewsRes,
    reportsRes,
  ] = await Promise.all([
    client.from('tasks').select('*').eq('user_id', userId).neq('status', 'deleted').order('created_at', { ascending: false }),
    client.from('task_repeats').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    client.from('habits').select('*').eq('user_id', userId).eq('archived', false).order('created_at', { ascending: true }),
    client.from('habit_logs').select('*').eq('user_id', userId),
    client.from('sleep_logs').select('*').eq('user_id', userId).order('date', { ascending: false }),
    client.from('goals').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    client.from('time_logs').select('*').eq('user_id', userId).order('started_at', { ascending: false }),
    client.from('reviews').select('*').eq('user_id', userId).order('date', { ascending: false }),
    client.from('weekly_reports').select('*').eq('user_id', userId).order('week_start', { ascending: false }).limit(1),
  ]);

  for (const res of [tasksRes, repeatsRes, habitsRes, habitLogsRes, sleepLogsRes, goalsRes, timeLogsRes, reviewsRes, reportsRes]) {
    if (res.error) throw new Error(res.error.message);
  }

  let tasks = (tasksRes.data ?? []).map(mapTask);
  const taskRepeats = (repeatsRes.data ?? []).map(mapTaskRepeat);
  const habits = (habitsRes.data ?? []).map(mapHabit);
  const habitLogs = (habitLogsRes.data ?? []).map(mapHabitLog);
  const sleepLogs = (sleepLogsRes.data ?? []).map(mapSleepLog);
  const goals = (goalsRes.data ?? []).map(mapGoal);
  const timeLogs = (timeLogsRes.data ?? []).map(mapTimeLog);
  const reviews = (reviewsRes.data ?? []).map(mapReview);

  const now = new Date();
  const tzDateKey = getDateKeyInTimezone(now, profile.timezone);
  if (lastCarryOverDate !== tzDateKey) {
    const carriedTasks = applyMidnightCarryOver(tasks, now, profile.timezone);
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

  // Idempotent repeat instance generation on app open (never backfills past days)
  if (taskRepeats.length > 0) {
    const missingInstances = generateRepeatInstancesForDate({
      rules: taskRepeats,
      existingTasks: tasks,
      userId,
      now,
      timezone: profile.timezone,
    });
    if (missingInstances.length > 0) {
      const insertRows = missingInstances.map((inst) => ({
        id: inst.id,
        user_id: userId,
        title: inst.title,
        notes: inst.notes,
        urgent: inst.urgent,
        important: inst.important,
        due_at: inst.dueAt,
        estimate_min: inst.estimateMin,
        status: 'todo',
        goal_id: asUuidOrUndefined(inst.goalId) ?? null,
        repeat_id: inst.repeatId,
        occurrence_date: inst.occurrenceDate,
      }));
      const { data: inserted } = await client
        .from('tasks')
        .upsert(insertRows, { onConflict: 'repeat_id,occurrence_date', ignoreDuplicates: true })
        .select('*');
      if (inserted && inserted.length > 0) {
        const mappedInserted = applyAutoUrgency(inserted.map(mapTask), now);
        const insertedIds = new Set(mappedInserted.map((t) => t.id));
        tasks = [...mappedInserted, ...tasks.filter((t) => !insertedIds.has(t.id))];
      }
    }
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
    taskRepeats,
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
    repeat?: {
      frequency: RepeatFrequency;
      daysOfWeek?: number[];
      startDate?: string;
      endDate?: string | null;
      timeOfDay?: string | null;
    } | null;
  }
): Promise<{ task: Task | null; taskRepeat: TaskRepeat | null }> {
  const { profile } = await ensureProfile(client, userId);
  const now = new Date();
  const tz = profile.timezone;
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

    const { data: ruleRow, error: ruleErr } = await client
      .from('task_repeats')
      .insert({
        user_id: userId,
        title: input.title,
        notes: input.notes ?? '',
        urgent: input.urgent,
        important: input.important,
        estimate_min: input.estimateMin ?? 25,
        time_of_day: derivedTime,
        frequency: input.repeat.frequency,
        days_of_week: input.repeat.daysOfWeek ?? [],
        start_date: startDate,
        end_date: input.repeat.endDate ?? null,
        paused: false,
        timezone: tz,
        goal_id: asUuidOrUndefined(input.goalId) ?? null,
      })
      .select('*')
      .single();
    if (ruleErr) throw new Error(ruleErr.message);
    const taskRepeat = mapTaskRepeat(ruleRow);

    let task: Task | null = null;
    if (isRepeatDueOnDate(taskRepeat, todayParts.dateKey, todayParts.dayOfWeek)) {
      const dueAt = zonedDateTimeToIso(todayParts.dateKey, taskRepeat.timeOfDay ?? null, tz);
      const { data: createdTask, error: taskErr } = await client
        .from('tasks')
        .upsert(
          {
            id: asUuidOrUndefined(input.id) ?? deterministicRepeatTaskId(taskRepeat.id, todayParts.dateKey),
            user_id: userId,
            title: taskRepeat.title,
            notes: taskRepeat.notes,
            urgent: taskRepeat.urgent,
            important: taskRepeat.important,
            due_at: dueAt,
            estimate_min: taskRepeat.estimateMin,
            status: 'todo',
            planned_start: input.plannedStart ?? null,
            goal_id: asUuidOrUndefined(input.goalId) ?? null,
            category: input.category ?? null,
            repeat_id: taskRepeat.id,
            occurrence_date: todayParts.dateKey,
          },
          { onConflict: 'repeat_id,occurrence_date', ignoreDuplicates: true }
        )
        .select('*')
        .maybeSingle();
      if (taskErr) throw new Error(taskErr.message);
      if (createdTask) task = applyAutoUrgency([mapTask(createdTask)], now)[0];
    }
    return { task, taskRepeat };
  }

  const uuid = asUuidOrUndefined(input.id);
  if (uuid) {
    const { data: existing } = await client
      .from('tasks')
      .select('*')
      .eq('id', uuid)
      .eq('user_id', userId)
      .maybeSingle();
    if (existing) return { task: applyAutoUrgency([mapTask(existing)], now)[0], taskRepeat: null };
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
  return { task: applyAutoUrgency([mapTask(data)], now)[0], taskRepeat: null };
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
    expectedUpdatedAt: string;
    scope: TaskScope;
    repeat: {
      frequency: RepeatFrequency;
      daysOfWeek?: number[];
      startDate?: string;
      endDate?: string | null;
      timeOfDay?: string | null;
    } | null;
  }>
): Promise<{ conflict: true; task: Task } | { conflict: false; task: Task } | null> {
  const { data: currentRow } = await client
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!currentRow) return null;

  const currentTask = mapTask(currentRow);
  if (
    updates.expectedUpdatedAt &&
    currentTask.updatedAt &&
    updates.expectedUpdatedAt !== currentTask.updatedAt
  ) {
    return { conflict: true, task: currentTask };
  }

  const { profile } = await ensureProfile(client, userId);
  const now = new Date();
  const tz = profile.timezone;
  const todayKey = getDatePartsInTimezone(now, tz).dateKey;

  const isCompletedEdit = currentTask.status === 'done' && (updates.status === undefined || updates.status === 'done');
  const patch: Record<string, unknown> = {};

  if (isCompletedEdit) {
    if (updates.title !== undefined) patch.title = updates.title;
    if (updates.notes !== undefined) patch.notes = updates.notes;
  } else {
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
          ? currentRow.completed_at || now.toISOString()
          : updates.status === 'todo' || updates.status === 'skipped'
            ? null
            : currentRow.completed_at;
    }

    if (!currentTask.repeatId && updates.repeat) {
      const occDate = currentTask.dueAt ? getDatePartsInTimezone(new Date(currentTask.dueAt), tz).dateKey : todayKey;
      const { data: newRule, error: ruleErr } = await client
        .from('task_repeats')
        .insert({
          user_id: userId,
          title: updates.title ?? currentTask.title,
          notes: updates.notes ?? currentTask.notes,
          urgent: updates.urgent ?? currentTask.urgent,
          important: updates.important ?? currentTask.important,
          estimate_min: updates.estimateMin ?? currentTask.estimateMin,
          time_of_day: updates.repeat.timeOfDay ?? null,
          frequency: updates.repeat.frequency,
          days_of_week: updates.repeat.daysOfWeek ?? [],
          start_date: updates.repeat.startDate || occDate,
          end_date: updates.repeat.endDate ?? null,
          timezone: tz,
          goal_id: asUuidOrUndefined(updates.goalId ?? currentTask.goalId) ?? null,
        })
        .select('*')
        .single();
      if (ruleErr) throw new Error(ruleErr.message);
      patch.repeat_id = newRule.id;
      patch.occurrence_date = occDate;
    } else if (currentTask.repeatId && updates.scope && updates.scope !== 'one') {
      const { data: oldRule } = await client
        .from('task_repeats')
        .select('*')
        .eq('id', currentTask.repeatId)
        .eq('user_id', userId)
        .maybeSingle();

      if (oldRule) {
        const effectiveDate = currentTask.occurrenceDate || todayKey;
        const nextTitle = updates.title ?? currentTask.title;
        const nextNotes = updates.notes ?? currentTask.notes;
        const nextUrgent = updates.urgent ?? currentTask.urgent;
        const nextImportant = updates.important ?? currentTask.important;
        const nextEst = updates.estimateMin ?? currentTask.estimateMin;

        if (updates.scope === 'future' && String(oldRule.start_date) < effectiveDate) {
          await client
            .from('task_repeats')
            .update({ end_date: addDaysToDateKey(effectiveDate, -1) })
            .eq('id', oldRule.id)
            .eq('user_id', userId);

          if (updates.repeat === null) {
            patch.repeat_id = null;
          } else {
            const { data: newRule, error: newRuleErr } = await client
              .from('task_repeats')
              .insert({
                user_id: userId,
                title: nextTitle,
                notes: nextNotes,
                urgent: nextUrgent,
                important: nextImportant,
                estimate_min: nextEst,
                time_of_day: updates.repeat?.timeOfDay !== undefined ? updates.repeat.timeOfDay : oldRule.time_of_day,
                frequency: updates.repeat?.frequency ?? oldRule.frequency,
                days_of_week: updates.repeat?.daysOfWeek ?? oldRule.days_of_week,
                start_date: effectiveDate,
                end_date: updates.repeat?.endDate !== undefined ? updates.repeat.endDate : oldRule.end_date,
                timezone: String(oldRule.timezone || tz),
                goal_id: asUuidOrUndefined(updates.goalId ?? (oldRule.goal_id as string | null)) ?? null,
              })
              .select('*')
              .single();
            if (newRuleErr) throw new Error(newRuleErr.message);
            patch.repeat_id = newRule.id;
            await client
              .from('tasks')
              .update({
                repeat_id: newRule.id,
                title: nextTitle,
                notes: nextNotes,
                urgent: nextUrgent,
                important: nextImportant,
                estimate_min: nextEst,
              })
              .eq('repeat_id', oldRule.id)
              .eq('user_id', userId)
              .neq('id', taskId)
              .in('status', ['todo', 'carried'])
              .gte('occurrence_date', effectiveDate);
          }
        } else {
          // 'all' or 'future' where rule started today/after
          if (updates.repeat === null) {
            await client.from('tasks').update({ repeat_id: null }).eq('repeat_id', oldRule.id).eq('user_id', userId);
            await client.from('task_repeats').delete().eq('id', oldRule.id).eq('user_id', userId);
            patch.repeat_id = null;
          } else {
            await client
              .from('task_repeats')
              .update({
                title: nextTitle,
                notes: nextNotes,
                urgent: nextUrgent,
                important: nextImportant,
                estimate_min: nextEst,
                time_of_day: updates.repeat?.timeOfDay !== undefined ? updates.repeat.timeOfDay : oldRule.time_of_day,
                frequency: updates.repeat?.frequency ?? oldRule.frequency,
                days_of_week: updates.repeat?.daysOfWeek ?? oldRule.days_of_week,
                end_date: updates.repeat?.endDate !== undefined ? updates.repeat.endDate : oldRule.end_date,
              })
              .eq('id', oldRule.id)
              .eq('user_id', userId);

            await client
              .from('tasks')
              .update({
                title: nextTitle,
                notes: nextNotes,
                urgent: nextUrgent,
                important: nextImportant,
                estimate_min: nextEst,
              })
              .eq('repeat_id', oldRule.id)
              .eq('user_id', userId)
              .neq('id', taskId)
              .in('status', ['todo', 'carried']);
          }
        }
      }
    }
  }

  if (Object.keys(patch).length === 0) {
    return { conflict: false, task: applyAutoUrgency([currentTask], now)[0] };
  }

  const { data, error } = await client
    .from('tasks')
    .update(patch)
    .eq('id', taskId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { conflict: false, task: applyAutoUrgency([mapTask(data)], now)[0] } : null;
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

export async function deleteSupabaseTask(
  client: SupabaseClient,
  userId: string,
  taskId: string,
  scope: TaskScope = 'one'
): Promise<boolean> {
  const { data: current } = await client
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!current) return false;

  const task = mapTask(current);
  if (!task.repeatId || scope === 'one') {
    const { data, error } = await client
      .from('tasks')
      .update({ status: 'deleted' })
      .eq('id', taskId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw new Error(error.message);
    return (data ?? []).length > 0;
  }

  const { profile } = await ensureProfile(client, userId);
  const todayKey = getDatePartsInTimezone(new Date(), profile.timezone).dateKey;
  const effectiveDate = task.occurrenceDate || todayKey;

  if (scope === 'future') {
    await client
      .from('task_repeats')
      .update({ end_date: addDaysToDateKey(effectiveDate, -1) })
      .eq('id', task.repeatId)
      .eq('user_id', userId);
    await client
      .from('tasks')
      .update({ status: 'deleted' })
      .eq('repeat_id', task.repeatId)
      .eq('user_id', userId)
      .in('status', ['todo', 'carried'])
      .gte('occurrence_date', effectiveDate);
    return true;
  }

  // scope === 'all' -> delete unfinished, keep completed/skipped history (repeat_id becomes null via ON DELETE SET NULL)
  await client
    .from('tasks')
    .update({ status: 'deleted' })
    .eq('repeat_id', task.repeatId)
    .eq('user_id', userId)
    .in('status', ['todo', 'carried']);
  await client.from('task_repeats').delete().eq('id', task.repeatId).eq('user_id', userId);
  return true;
}

export async function updateSupabaseTaskRepeat(
  client: SupabaseClient,
  userId: string,
  repeatId: string,
  updates: Partial<{
    title: string;
    notes: string;
    urgent: boolean;
    important: boolean;
    estimateMin: number;
    timeOfDay: string | null;
    frequency: RepeatFrequency;
    daysOfWeek: number[];
    endDate: string | null;
    paused: boolean;
  }>
): Promise<TaskRepeat | null> {
  const patch: Record<string, unknown> = {};
  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.notes !== undefined) patch.notes = updates.notes;
  if (updates.urgent !== undefined) patch.urgent = updates.urgent;
  if (updates.important !== undefined) patch.important = updates.important;
  if (updates.estimateMin !== undefined) patch.estimate_min = updates.estimateMin;
  if (updates.timeOfDay !== undefined) patch.time_of_day = updates.timeOfDay;
  if (updates.frequency !== undefined) patch.frequency = updates.frequency;
  if (updates.daysOfWeek !== undefined) patch.days_of_week = updates.daysOfWeek;
  if (updates.endDate !== undefined) patch.end_date = updates.endDate;
  if (updates.paused !== undefined) patch.paused = updates.paused;

  const { data, error } = await client
    .from('task_repeats')
    .update(patch)
    .eq('id', repeatId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapTaskRepeat(data) : null;
}

export async function deleteSupabaseTaskRepeat(
  client: SupabaseClient,
  userId: string,
  repeatId: string
): Promise<boolean> {
  await client
    .from('tasks')
    .update({ status: 'deleted' })
    .eq('repeat_id', repeatId)
    .eq('user_id', userId)
    .in('status', ['todo', 'carried']);
  const { data, error } = await client
    .from('task_repeats')
    .delete()
    .eq('id', repeatId)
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
  const carried = applyMidnightCarryOver(current, new Date(), profile.timezone);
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

export async function updateSupabaseHabit(
  client: SupabaseClient,
  userId: string,
  habitId: string,
  patch: { name?: string; targetPerDay?: number }
): Promise<Habit | null> {
  const dbPatch: Record<string, unknown> = {};
  if (patch.name !== undefined) dbPatch.name = patch.name;
  if (patch.targetPerDay !== undefined) dbPatch.target_per_day = patch.targetPerDay;
  if (Object.keys(dbPatch).length === 0) return null;

  const { data, error } = await client
    .from('habits')
    .update(dbPatch)
    .eq('id', habitId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapHabit(data) : null;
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
    pushEnabled: boolean;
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
  if (updates.pushEnabled !== undefined) patch.push_enabled = updates.pushEnabled;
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

export interface SupabaseFeedbackRow {
  id: string;
  userId: string | null;
  category: 'bug' | 'feedback' | 'feature';
  message: string;
  page: string;
  viewport: string;
  appVersion: string;
  userAgent: string;
  contactEmail: string | null;
  emailStatus: 'pending' | 'sent' | 'failed';
  emailAttempts: number;
  createdAt: string;
}

export async function submitSupabaseFeedback(
  client: SupabaseClient,
  userId: string,
  input: {
    category: 'bug' | 'feedback' | 'feature';
    message: string;
    page: string;
    viewport: string;
    appVersion?: string;
    userAgent?: string;
  }
): Promise<{ id: string; createdAt: string }> {
  await ensureProfile(client, userId);
  const { data, error } = await client
    .from('feedback')
    .insert({
      user_id: userId,
      category: input.category,
      message: input.message,
      page: input.page,
      viewport: input.viewport,
      app_version: input.appVersion ?? '0.1.0',
      user_agent: input.userAgent ?? 'unknown',
      email_status: 'pending',
      email_attempts: 0,
    })
    .select('id, created_at')
    .single();
  if (error) throw new Error(error.message);
  return { id: String(data.id), createdAt: String(data.created_at) };
}

export async function updateSupabaseFeedbackEmailStatus(
  adminClient: SupabaseClient,
  feedbackId: string,
  patch: {
    emailStatus: 'pending' | 'sent' | 'failed';
    emailAttempts: number;
    lastEmailError: string | null;
    lastAttemptAt: string;
    nextRetryAt: string | null;
  }
): Promise<void> {
  const { error } = await adminClient
    .from('feedback')
    .update({
      email_status: patch.emailStatus,
      email_attempts: patch.emailAttempts,
      last_email_error: patch.lastEmailError,
      last_attempt_at: patch.lastAttemptAt,
      next_retry_at: patch.nextRetryAt,
    })
    .eq('id', feedbackId);
  if (error) throw new Error(error.message);
}

export async function listSupabaseRetryableFeedback(
  adminClient: SupabaseClient,
  nowIso = new Date().toISOString(),
  limit = 20
): Promise<SupabaseFeedbackRow[]> {
  const { data, error } = await adminClient
    .from('feedback')
    .select('id, user_id, category, message, page, viewport, app_version, user_agent, contact_email, email_status, email_attempts, next_retry_at, created_at')
    .in('email_status', ['pending', 'failed'])
    .lt('email_attempts', 5)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);
  const nowMs = Date.parse(nowIso);
  return (data ?? [])
    .filter((row) => {
      const status = String(row.email_status);
      const nextRetry = row.next_retry_at ? Date.parse(String(row.next_retry_at)) : null;
      const createdAtMs = Date.parse(String(row.created_at));
      if (status === 'pending' && nowMs - createdAtMs < 60_000) return false;
      if (nextRetry !== null && nextRetry > nowMs) return false;
      return true;
    })
    .map((row) => ({
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      category: String(row.category) as 'bug' | 'feedback' | 'feature',
      message: String(row.message),
      page: String(row.page || '/today'),
      viewport: String(row.viewport || 'unknown'),
      appVersion: String(row.app_version || '0.1.0'),
      userAgent: String(row.user_agent || 'unknown'),
      contactEmail: row.contact_email ? String(row.contact_email) : null,
      emailStatus: String(row.email_status) as 'pending' | 'sent' | 'failed',
      emailAttempts: Number(row.email_attempts ?? 0),
      createdAt: String(row.created_at),
    }));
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

function mapSyllabusSubject(row: Record<string, unknown>): SyllabusSubject {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    examDate: row.exam_date ? String(row.exam_date).slice(0, 10) : null,
    createdAt: String(row.created_at),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapSyllabusUnit(row: Record<string, unknown>): SyllabusUnit {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    subjectId: String(row.subject_id),
    title: String(row.title),
    position: Number(row.position ?? 0),
    createdAt: String(row.created_at),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapSyllabusTopic(row: Record<string, unknown>): SyllabusTopic {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    subjectId: String(row.subject_id),
    unitId: String(row.unit_id),
    title: String(row.title),
    status: String(row.status || 'not_started') as SyllabusTopicStatus,
    position: Number(row.position ?? 0),
    createdAt: String(row.created_at),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export async function getSupabaseSyllabus(client: SupabaseClient, userId: string): Promise<{
  subjects: SyllabusSubject[];
  units: SyllabusUnit[];
  topics: SyllabusTopic[];
}> {
  const [subRes, unitRes, topicRes] = await Promise.all([
    client.from('syllabus_subjects').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    client.from('syllabus_units').select('*').eq('user_id', userId).order('position', { ascending: true }).order('created_at', { ascending: true }),
    client.from('syllabus_topics').select('*').eq('user_id', userId).order('position', { ascending: true }).order('created_at', { ascending: true }),
  ]);
  if (subRes.error) throw new Error(subRes.error.message);
  if (unitRes.error) throw new Error(unitRes.error.message);
  if (topicRes.error) throw new Error(topicRes.error.message);
  return {
    subjects: (subRes.data ?? []).map(mapSyllabusSubject),
    units: (unitRes.data ?? []).map(mapSyllabusUnit),
    topics: (topicRes.data ?? []).map(mapSyllabusTopic),
  };
}

export async function createSupabaseSyllabusSubject(
  client: SupabaseClient,
  userId: string,
  title: string,
  examDate: string | null = null,
  id?: string
): Promise<SyllabusSubject> {
  await ensureProfile(client, userId);
  const uuid = asUuidOrUndefined(id);
  const row: Record<string, unknown> = { user_id: userId, title, exam_date: examDate ?? null };
  if (uuid) row.id = uuid;
  const { data, error } = await client.from('syllabus_subjects').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return mapSyllabusSubject(data);
}

export async function updateSupabaseSyllabusSubject(
  client: SupabaseClient,
  userId: string,
  subjectId: string,
  updates: { title?: string; examDate?: string | null }
): Promise<SyllabusSubject | null> {
  const patch: Record<string, unknown> = {};
  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.examDate !== undefined) patch.exam_date = updates.examDate;
  const { data, error } = await client
    .from('syllabus_subjects')
    .update(patch)
    .eq('id', subjectId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapSyllabusSubject(data) : null;
}

export async function deleteSupabaseSyllabusSubject(
  client: SupabaseClient,
  userId: string,
  subjectId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('syllabus_subjects')
    .delete()
    .eq('id', subjectId)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function createSupabaseSyllabusUnit(
  client: SupabaseClient,
  userId: string,
  subjectId: string,
  title: string,
  topics: string[] = [],
  id?: string
): Promise<{ unit: SyllabusUnit; topics: SyllabusTopic[] }> {
  const { count } = await client
    .from('syllabus_units')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('subject_id', subjectId);
  const uuid = asUuidOrUndefined(id);
  const row: Record<string, unknown> = {
    user_id: userId,
    subject_id: subjectId,
    title,
    position: count ?? 0,
  };
  if (uuid) row.id = uuid;
  const { data, error } = await client.from('syllabus_units').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  const unit = mapSyllabusUnit(data);
  const insertedTopics =
    topics.length > 0
      ? await createSupabaseSyllabusTopics(client, userId, unit.id, topics)
      : [];
  return { unit, topics: insertedTopics };
}

export async function deleteSupabaseSyllabusUnit(
  client: SupabaseClient,
  userId: string,
  unitId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('syllabus_units')
    .delete()
    .eq('id', unitId)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function createSupabaseSyllabusTopics(
  client: SupabaseClient,
  userId: string,
  unitId: string,
  titles: string[]
): Promise<SyllabusTopic[]> {
  const { data: unitRow, error: unitErr } = await client
    .from('syllabus_units')
    .select('id, subject_id')
    .eq('id', unitId)
    .eq('user_id', userId)
    .maybeSingle();
  if (unitErr) throw new Error(unitErr.message);
  if (!unitRow) throw new Error('Unit not found.');

  const { count } = await client
    .from('syllabus_topics')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('unit_id', unitId);

  const startPos = count ?? 0;
  const rows = titles.map((title, idx) => ({
    user_id: userId,
    subject_id: String(unitRow.subject_id),
    unit_id: unitId,
    title,
    status: 'not_started',
    position: startPos + idx,
  }));
  const { data, error } = await client.from('syllabus_topics').insert(rows).select('*');
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapSyllabusTopic);
}

export async function updateSupabaseSyllabusTopic(
  client: SupabaseClient,
  userId: string,
  topicId: string,
  updates: { title?: string; status?: SyllabusTopicStatus }
): Promise<SyllabusTopic | null> {
  const patch: Record<string, unknown> = {};
  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.status !== undefined) patch.status = updates.status;
  const { data, error } = await client
    .from('syllabus_topics')
    .update(patch)
    .eq('id', topicId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapSyllabusTopic(data) : null;
}

export async function deleteSupabaseSyllabusTopic(
  client: SupabaseClient,
  userId: string,
  topicId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('syllabus_topics')
    .delete()
    .eq('id', topicId)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function mapGroupMember(row: Record<string, unknown>): StudyGroupMember {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    userId: String(row.user_id),
    role: row.role === 'owner' ? 'owner' : 'member',
    displayName: String(row.display_name || 'Student Planner'),
    joinedAt: String(row.joined_at || new Date().toISOString()),
  };
}

function mapStudyGroup(
  row: Record<string, unknown>,
  members: StudyGroupMember[],
  userId: string
): StudyGroup {
  const me = members.find((m) => m.userId === userId);
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    name: String(row.name),
    inviteCode: String(row.invite_code),
    nextSessionAt: row.next_session_at ? String(row.next_session_at) : null,
    createdAt: String(row.created_at),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    members,
    myRole: me?.role ?? (String(row.owner_id) === userId ? 'owner' : 'member'),
  };
}

export async function listSupabaseStudyGroups(
  client: SupabaseClient,
  userId: string
): Promise<StudyGroup[]> {
  const { data: groupsData, error: gErr } = await client
    .from('study_groups')
    .select('*')
    .order('created_at', { ascending: false });
  if (gErr) throw new Error(gErr.message);

  const groups = groupsData ?? [];
  if (groups.length === 0) return [];

  const groupIds = groups.map((g) => String(g.id));
  const { data: membersData, error: mErr } = await client
    .from('study_group_members')
    .select('*')
    .in('group_id', groupIds)
    .order('joined_at', { ascending: true });
  if (mErr) throw new Error(mErr.message);

  const membersByGroup = new Map<string, StudyGroupMember[]>();
  for (const row of membersData ?? []) {
    const mapped = mapGroupMember(row);
    const list = membersByGroup.get(mapped.groupId) ?? [];
    list.push(mapped);
    membersByGroup.set(mapped.groupId, list);
  }

  return groups.map((g) => mapStudyGroup(g, membersByGroup.get(String(g.id)) ?? [], userId));
}

export async function createSupabaseStudyGroup(
  client: SupabaseClient,
  userId: string,
  name: string,
  nextSessionAt: string | null = null
): Promise<StudyGroup> {
  await ensureProfile(client, userId);
  const inviteCode = generateInviteCode();
  const { data, error } = await client
    .from('study_groups')
    .insert({
      owner_id: userId,
      name,
      invite_code: inviteCode,
      next_session_at: nextSessionAt,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  const groupId = String(data.id);
  const { data: membersData } = await client
    .from('study_group_members')
    .select('*')
    .eq('group_id', groupId);
  return mapStudyGroup(data, (membersData ?? []).map(mapGroupMember), userId);
}

export async function joinSupabaseStudyGroupByCode(
  client: SupabaseClient,
  userId: string,
  inviteCode: string
): Promise<StudyGroup | null> {
  await ensureProfile(client, userId);
  const { data: groupId, error } = await client.rpc('join_study_group_by_code', {
    code: inviteCode.trim().toUpperCase(),
  });
  if (error) throw new Error(error.message);
  if (!groupId) return null;

  const { data: groupRow, error: gErr } = await client
    .from('study_groups')
    .select('*')
    .eq('id', String(groupId))
    .maybeSingle();
  if (gErr) throw new Error(gErr.message);
  if (!groupRow) return null;

  const { data: membersData } = await client
    .from('study_group_members')
    .select('*')
    .eq('group_id', String(groupId))
    .order('joined_at', { ascending: true });
  return mapStudyGroup(groupRow, (membersData ?? []).map(mapGroupMember), userId);
}

export async function updateSupabaseStudyGroup(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  updates: { name?: string; nextSessionAt?: string | null }
): Promise<StudyGroup | null> {
  const patch: Record<string, unknown> = {};
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.nextSessionAt !== undefined) patch.next_session_at = updates.nextSessionAt;
  const { data, error } = await client
    .from('study_groups')
    .update(patch)
    .eq('id', groupId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const { data: membersData } = await client
    .from('study_group_members')
    .select('*')
    .eq('group_id', groupId)
    .order('joined_at', { ascending: true });
  return mapStudyGroup(data, (membersData ?? []).map(mapGroupMember), userId);
}

export async function leaveSupabaseStudyGroup(
  client: SupabaseClient,
  userId: string,
  groupId: string
): Promise<{ ok: boolean; reason?: string }> {
  const { data: member } = await client
    .from('study_group_members')
    .select('id, role')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!member) return { ok: false, reason: 'not_found' };
  if (member.role === 'owner') return { ok: false, reason: 'owner_cannot_leave' };

  const { error } = await client
    .from('study_group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function deleteSupabaseStudyGroup(
  client: SupabaseClient,
  userId: string,
  groupId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('study_groups')
    .delete()
    .eq('id', groupId)
    .eq('owner_id', userId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

function mapGroupSubject(row: Record<string, unknown>): GroupSyllabusSubject {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    createdBy: String(row.created_by),
    title: String(row.title),
    examDate: row.exam_date ? String(row.exam_date).slice(0, 10) : null,
    createdAt: String(row.created_at),
  };
}

function mapGroupUnit(row: Record<string, unknown>): GroupSyllabusUnit {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    subjectId: String(row.subject_id),
    createdBy: String(row.created_by),
    title: String(row.title),
    position: Number(row.position ?? 0),
    createdAt: String(row.created_at),
  };
}

function mapGroupTopic(row: Record<string, unknown>): GroupSyllabusTopic {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    subjectId: String(row.subject_id),
    unitId: String(row.unit_id),
    createdBy: String(row.created_by),
    title: String(row.title),
    position: Number(row.position ?? 0),
    createdAt: String(row.created_at),
  };
}

function mapGroupProgress(row: Record<string, unknown>): GroupTopicProgress {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    topicId: String(row.topic_id),
    userId: String(row.user_id),
    status: String(row.status || 'not_started') as SyllabusTopicStatus,
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export async function getSupabaseGroupWorkspace(
  client: SupabaseClient,
  userId: string,
  groupId: string
) {
  const { data: groupRow, error: gErr } = await client
    .from('study_groups')
    .select('*')
    .eq('id', groupId)
    .maybeSingle();
  if (gErr) throw new Error(gErr.message);
  if (!groupRow) return null;

  const [membersRes, subRes, unitRes, topicRes, progRes, tasksRes, notesRes, timerRes, helpRes, replyRes, helperRes, actRes] = await Promise.all([
    client.from('study_group_members').select('*').eq('group_id', groupId).order('joined_at', { ascending: true }),
    client.from('group_syllabus_subjects').select('*').eq('group_id', groupId).order('created_at', { ascending: true }),
    client.from('group_syllabus_units').select('*').eq('group_id', groupId).order('position', { ascending: true }).order('created_at', { ascending: true }),
    client.from('group_syllabus_topics').select('*').eq('group_id', groupId).order('position', { ascending: true }).order('created_at', { ascending: true }),
    client.from('group_topic_progress').select('*').eq('group_id', groupId),
    client.from('group_tasks').select('*').eq('group_id', groupId).order('created_at', { ascending: false }),
    client.from('group_notes').select('*').eq('group_id', groupId).order('created_at', { ascending: false }),
    client.from('group_timer_state').select('*').eq('group_id', groupId).maybeSingle(),
    client.from('group_topic_help').select('*').eq('group_id', groupId).order('created_at', { ascending: false }),
    client.from('group_topic_help_replies').select('*').eq('group_id', groupId).order('created_at', { ascending: true }),
    client.from('group_topic_helpers').select('*').eq('group_id', groupId).order('created_at', { ascending: true }),
    client.from('group_activity').select('*').eq('group_id', groupId).order('created_at', { ascending: false }).limit(25),
  ]);
  if (membersRes.error) throw new Error(membersRes.error.message);
  if (subRes.error) throw new Error(subRes.error.message);
  if (unitRes.error) throw new Error(unitRes.error.message);
  if (topicRes.error) throw new Error(topicRes.error.message);
  if (progRes.error) throw new Error(progRes.error.message);
  if (tasksRes.error) throw new Error(tasksRes.error.message);
  if (notesRes.error) throw new Error(notesRes.error.message);
  if (timerRes.error) throw new Error(timerRes.error.message);
  if (helpRes.error) throw new Error(helpRes.error.message);
  if (replyRes.error) throw new Error(replyRes.error.message);
  if (helperRes.error) throw new Error(helperRes.error.message);
  if (actRes.error) throw new Error(actRes.error.message);

  const members = (membersRes.data ?? []).map(mapGroupMember);
  const repliesByHelp = new Map<string, GroupHelpReply[]>();
  for (const r of replyRes.data ?? []) {
    const mapped: GroupHelpReply = {
      id: String(r.id),
      helpId: String(r.help_id),
      userId: String(r.user_id),
      authorName: String(r.author_name || 'Teammate'),
      message: String(r.message),
      createdAt: String(r.created_at),
    };
    const arr = repliesByHelp.get(mapped.helpId) ?? [];
    arr.push(mapped);
    repliesByHelp.set(mapped.helpId, arr);
  }

  const timerRow = timerRes.data;
  const timer: GroupTimerState = timerRow
    ? {
        groupId,
        phase: timerRow.phase === 'shortBreak' ? 'shortBreak' : 'focus',
        status: (['idle', 'running', 'paused'].includes(String(timerRow.status))
          ? String(timerRow.status)
          : 'idle') as GroupTimerState['status'],
        durationSec: Number(timerRow.duration_sec ?? 1500),
        remainingSec: Number(timerRow.remaining_sec ?? 1500),
        endAt: timerRow.end_at ? String(timerRow.end_at) : null,
        updatedByName: String(timerRow.updated_by_name || 'Member'),
        updatedAt: String(timerRow.updated_at || new Date().toISOString()),
      }
    : {
        groupId,
        phase: 'focus',
        status: 'idle',
        durationSec: 1500,
        remainingSec: 1500,
        endAt: null,
        updatedByName: 'Group',
        updatedAt: new Date().toISOString(),
      };

  return {
    group: mapStudyGroup(groupRow, members, userId),
    subjects: (subRes.data ?? []).map(mapGroupSubject),
    units: (unitRes.data ?? []).map(mapGroupUnit),
    topics: (topicRes.data ?? []).map(mapGroupTopic),
    progress: (progRes.data ?? []).map(mapGroupProgress),
    tasks: (tasksRes.data ?? []).map(mapGroupTask),
    notes: (notesRes.data ?? []).map(mapGroupNote),
    timer,
    helpRequests: (helpRes.data ?? []).map((h) => ({
      id: String(h.id),
      groupId: String(h.group_id),
      topicId: String(h.topic_id),
      userId: String(h.user_id),
      requesterName: String(h.requester_name || 'Member'),
      note: String(h.note ?? ''),
      resolved: Boolean(h.resolved),
      createdAt: String(h.created_at),
      replies: repliesByHelp.get(String(h.id)) ?? [],
    })),
    topicHelpers: (helperRes.data ?? []).map((th): GroupTopicHelper => ({
      id: String(th.id),
      groupId: String(th.group_id),
      topicId: String(th.topic_id),
      userId: String(th.user_id),
      helperName: String(th.helper_name || 'Member'),
      note: String(th.note ?? ''),
      createdAt: String(th.created_at),
    })),
    activity: (actRes.data ?? []).map((a) => ({
      id: String(a.id),
      groupId: String(a.group_id),
      actorId: String(a.actor_id),
      actorName: String(a.actor_name || 'Member'),
      kind: String(a.kind),
      summary: String(a.summary),
      createdAt: String(a.created_at),
    })),
  };
}

export async function createSupabaseGroupSubject(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  title: string,
  examDate: string | null = null
): Promise<GroupSyllabusSubject> {
  const { data, error } = await client
    .from('group_syllabus_subjects')
    .insert({ group_id: groupId, created_by: userId, title, exam_date: examDate })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapGroupSubject(data);
}

export async function deleteSupabaseGroupSubject(
  client: SupabaseClient,
  groupId: string,
  subjectId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('group_syllabus_subjects')
    .delete()
    .eq('id', subjectId)
    .eq('group_id', groupId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function createSupabaseGroupUnit(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  subjectId: string,
  title: string,
  topicTitles: string[] = []
): Promise<{ unit: GroupSyllabusUnit; topics: GroupSyllabusTopic[] }> {
  const { count } = await client
    .from('group_syllabus_units')
    .select('id', { count: 'exact', head: true })
    .eq('group_id', groupId)
    .eq('subject_id', subjectId);
  const { data, error } = await client
    .from('group_syllabus_units')
    .insert({
      group_id: groupId,
      subject_id: subjectId,
      created_by: userId,
      title,
      position: count ?? 0,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  const unit = mapGroupUnit(data);
  const topics =
    topicTitles.length > 0
      ? await createSupabaseGroupTopics(client, userId, groupId, unit.id, topicTitles)
      : [];
  return { unit, topics };
}

export async function deleteSupabaseGroupUnit(
  client: SupabaseClient,
  groupId: string,
  unitId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('group_syllabus_units')
    .delete()
    .eq('id', unitId)
    .eq('group_id', groupId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function createSupabaseGroupTopics(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  unitId: string,
  titles: string[]
): Promise<GroupSyllabusTopic[]> {
  const { data: unitRow, error: uErr } = await client
    .from('group_syllabus_units')
    .select('id, subject_id')
    .eq('id', unitId)
    .eq('group_id', groupId)
    .maybeSingle();
  if (uErr) throw new Error(uErr.message);
  if (!unitRow) throw new Error('Group unit not found.');

  const { count } = await client
    .from('group_syllabus_topics')
    .select('id', { count: 'exact', head: true })
    .eq('group_id', groupId)
    .eq('unit_id', unitId);

  const startPos = count ?? 0;
  const rows = titles.map((title, idx) => ({
    group_id: groupId,
    subject_id: String(unitRow.subject_id),
    unit_id: unitId,
    created_by: userId,
    title,
    position: startPos + idx,
  }));
  const { data, error } = await client.from('group_syllabus_topics').insert(rows).select('*');
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapGroupTopic);
}

export async function upsertSupabaseGroupTopicProgress(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  topicId: string,
  status: SyllabusTopicStatus
): Promise<GroupTopicProgress> {
  const { data, error } = await client
    .from('group_topic_progress')
    .upsert(
      { group_id: groupId, topic_id: topicId, user_id: userId, status },
      { onConflict: 'topic_id,user_id' }
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  const name = await getGroupMemberDisplayName(client, groupId, userId);
  await recordSupabaseGroupActivity(client, groupId, userId, name, 'progress', `${name} updated topic status to ${status.replace('_', ' ')}`);
  return mapGroupProgress(data);
}

function mapGroupTask(row: Record<string, unknown>): GroupTask {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    createdBy: String(row.created_by),
    authorName: String(row.author_name || 'Member'),
    title: String(row.title),
    done: Boolean(row.done),
    createdAt: String(row.created_at),
  };
}

function mapGroupNote(row: Record<string, unknown>): GroupNote {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    createdBy: String(row.created_by),
    authorName: String(row.author_name || 'Member'),
    title: String(row.title),
    body: String(row.body ?? ''),
    linkUrl: row.link_url ? String(row.link_url) : null,
    createdAt: String(row.created_at),
  };
}

async function getGroupMemberDisplayName(
  client: SupabaseClient,
  groupId: string,
  userId: string
): Promise<string> {
  const { data } = await client
    .from('study_group_members')
    .select('display_name')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .maybeSingle();
  return data?.display_name ? String(data.display_name) : 'Member';
}

async function recordSupabaseGroupActivity(
  client: SupabaseClient,
  groupId: string,
  actorId: string,
  actorName: string,
  kind: string,
  summary: string
): Promise<void> {
  await client.from('group_activity').insert({
    group_id: groupId,
    actor_id: actorId,
    actor_name: actorName,
    kind,
    summary: summary.slice(0, 240),
  });
}

export async function createSupabaseGroupTask(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  title: string
): Promise<GroupTask> {
  const authorName = await getGroupMemberDisplayName(client, groupId, userId);
  const { data, error } = await client
    .from('group_tasks')
    .insert({ group_id: groupId, created_by: userId, author_name: authorName, title })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  await recordSupabaseGroupActivity(client, groupId, userId, authorName, 'task', `${authorName} added task "${title}"`);
  return mapGroupTask(data);
}

export async function toggleSupabaseGroupTask(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  taskId: string,
  done: boolean
): Promise<GroupTask | null> {
  const { data, error } = await client
    .from('group_tasks')
    .update({ done })
    .eq('id', taskId)
    .eq('group_id', groupId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  if (done) {
    const actorName = await getGroupMemberDisplayName(client, groupId, userId);
    await recordSupabaseGroupActivity(client, groupId, userId, actorName, 'task', `${actorName} finished "${data.title}"`);
  }
  return mapGroupTask(data);
}

export async function deleteSupabaseGroupTask(
  client: SupabaseClient,
  groupId: string,
  taskId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('group_tasks')
    .delete()
    .eq('id', taskId)
    .eq('group_id', groupId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function createSupabaseGroupNote(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  title: string,
  body: string,
  linkUrl: string | null
): Promise<GroupNote> {
  const authorName = await getGroupMemberDisplayName(client, groupId, userId);
  const { data, error } = await client
    .from('group_notes')
    .insert({
      group_id: groupId,
      created_by: userId,
      author_name: authorName,
      title,
      body,
      link_url: linkUrl || null,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  await recordSupabaseGroupActivity(client, groupId, userId, authorName, 'note', `${authorName} shared "${title}"`);
  return mapGroupNote(data);
}

export async function deleteSupabaseGroupNote(
  client: SupabaseClient,
  groupId: string,
  noteId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('group_notes')
    .delete()
    .eq('id', noteId)
    .eq('group_id', groupId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function updateSupabaseGroupTimer(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  input: {
    action: 'start' | 'pause' | 'resume' | 'reset' | 'setDuration';
    phase?: 'focus' | 'shortBreak';
    durationSec?: number;
  }
): Promise<GroupTimerState> {
  const actorName = await getGroupMemberDisplayName(client, groupId, userId);
  const { data: existing } = await client
    .from('group_timer_state')
    .select('*')
    .eq('group_id', groupId)
    .maybeSingle();

  const curPhase = (existing?.phase === 'shortBreak' ? 'shortBreak' : 'focus') as 'focus' | 'shortBreak';
  const curDur = Number(existing?.duration_sec ?? 1500);
  const curStatus = String(existing?.status ?? 'idle');
  const curEndAt = existing?.end_at ? Date.parse(String(existing.end_at)) : null;
  const curRemaining =
    curStatus === 'running' && curEndAt
      ? Math.max(0, Math.ceil((curEndAt - Date.now()) / 1000))
      : Number(existing?.remaining_sec ?? curDur);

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
    await recordSupabaseGroupActivity(
      client,
      groupId,
      userId,
      actorName,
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
  } else {
    nextStatus = 'idle';
    nextRemaining = nextDur;
    nextEndAt = null;
  }

  const { data, error } = await client
    .from('group_timer_state')
    .upsert(
      {
        group_id: groupId,
        phase: nextPhase,
        status: nextStatus,
        duration_sec: nextDur,
        remaining_sec: nextRemaining,
        end_at: nextEndAt,
        updated_by: userId,
        updated_by_name: actorName,
      },
      { onConflict: 'group_id' }
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  return {
    groupId,
    phase: data.phase === 'shortBreak' ? 'shortBreak' : 'focus',
    status: String(data.status) as GroupTimerState['status'],
    durationSec: Number(data.duration_sec),
    remainingSec: Number(data.remaining_sec),
    endAt: data.end_at ? String(data.end_at) : null,
    updatedByName: String(data.updated_by_name || actorName),
    updatedAt: String(data.updated_at || new Date().toISOString()),
  };
}

export async function createSupabaseGroupHelp(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  topicId: string,
  note: string
): Promise<GroupTopicHelp> {
  const requesterName = await getGroupMemberDisplayName(client, groupId, userId);
  const { data: topicRow } = await client
    .from('group_syllabus_topics')
    .select('title')
    .eq('id', topicId)
    .eq('group_id', groupId)
    .maybeSingle();
  const { data, error } = await client
    .from('group_topic_help')
    .insert({
      group_id: groupId,
      topic_id: topicId,
      user_id: userId,
      requester_name: requesterName,
      note,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  await recordSupabaseGroupActivity(
    client,
    groupId,
    userId,
    requesterName,
    'help',
    `${requesterName} asked for help on "${topicRow?.title || 'a topic'}"`
  );
  return {
    id: String(data.id),
    groupId: String(data.group_id),
    topicId: String(data.topic_id),
    userId: String(data.user_id),
    requesterName: String(data.requester_name || requesterName),
    note: String(data.note ?? ''),
    resolved: Boolean(data.resolved),
    createdAt: String(data.created_at),
    replies: [],
  };
}

export async function createSupabaseGroupHelpReply(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  helpId: string,
  message: string
): Promise<GroupHelpReply> {
  const authorName = await getGroupMemberDisplayName(client, groupId, userId);
  const { data, error } = await client
    .from('group_topic_help_replies')
    .insert({
      group_id: groupId,
      help_id: helpId,
      user_id: userId,
      author_name: authorName,
      message,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  await recordSupabaseGroupActivity(
    client,
    groupId,
    userId,
    authorName,
    'help',
    `${authorName} offered help in a topic thread`
  );
  return {
    id: String(data.id),
    helpId: String(data.help_id),
    userId: String(data.user_id),
    authorName: String(data.author_name || authorName),
    message: String(data.message),
    createdAt: String(data.created_at),
  };
}

export async function resolveSupabaseGroupHelp(
  client: SupabaseClient,
  groupId: string,
  helpId: string,
  resolved: boolean
): Promise<boolean> {
  const { data, error } = await client
    .from('group_topic_help')
    .update({ resolved })
    .eq('id', helpId)
    .eq('group_id', groupId)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function removeSupabaseGroupMember(
  client: SupabaseClient,
  actorUserId: string,
  groupId: string,
  targetUserId: string
): Promise<{ ok: boolean; reason?: 'not_found' | 'forbidden' | 'cannot_remove_owner' }> {
  const { data: actor } = await client
    .from('study_group_members')
    .select('role, display_name')
    .eq('group_id', groupId)
    .eq('user_id', actorUserId)
    .maybeSingle();
  if (!actor) return { ok: false, reason: 'not_found' };
  if (actor.role !== 'owner') return { ok: false, reason: 'forbidden' };
  if (targetUserId === actorUserId) return { ok: false, reason: 'cannot_remove_owner' };

  const { data: deleted, error } = await client
    .from('study_group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', targetUserId)
    .select('id, display_name');
  if (error) throw new Error(error.message);
  if (!deleted || deleted.length === 0) return { ok: false, reason: 'not_found' };

  const actorName = String(actor.display_name || 'Owner');
  const targetName = String(deleted[0].display_name || 'Member');
  await recordSupabaseGroupActivity(client, groupId, actorUserId, actorName, 'member', `${actorName} removed ${targetName}`);
  return { ok: true };
}

export async function toggleSupabaseGroupTopicHelper(
  client: SupabaseClient,
  userId: string,
  groupId: string,
  topicId: string,
  canHelp: boolean,
  note = ''
): Promise<{ active: boolean; helper?: GroupTopicHelper }> {
  const helperName = await getGroupMemberDisplayName(client, groupId, userId);
  if (!canHelp) {
    const { error } = await client
      .from('group_topic_helpers')
      .delete()
      .eq('group_id', groupId)
      .eq('topic_id', topicId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    return { active: false };
  }

  const { data, error } = await client
    .from('group_topic_helpers')
    .upsert(
      { group_id: groupId, topic_id: topicId, user_id: userId, helper_name: helperName, note },
      { onConflict: 'topic_id,user_id' }
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  const { data: topicRow } = await client
    .from('group_syllabus_topics')
    .select('title')
    .eq('id', topicId)
    .maybeSingle();
  await recordSupabaseGroupActivity(
    client,
    groupId,
    userId,
    helperName,
    'help',
    `${helperName} offered to teach "${topicRow?.title || 'a topic'}"`
  );
  return {
    active: true,
    helper: {
      id: String(data.id),
      groupId: String(data.group_id),
      topicId: String(data.topic_id),
      userId: String(data.user_id),
      helperName: String(data.helper_name || helperName),
      note: String(data.note ?? ''),
      createdAt: String(data.created_at),
    },
  };
}
