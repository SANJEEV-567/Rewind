import {
  Goal,
  Habit,
  HabitLog,
  Quadrant,
  RepeatFrequency,
  Review,
  SleepLog,
  SyllabusTopicStatus,
  Task,
  TaskRepeat,
  TimeLog,
} from '../types/rewind.js';

export const DAY_SHORT_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function getDatePartsInTimezone(
  date: Date,
  timezone?: string
): { year: number; month: number; day: number; dateKey: string; dayOfWeek: number } {
  const tz = timezone || undefined;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
    }).formatToParts(date);
    const y = Number(parts.find((p) => p.type === 'year')?.value);
    const m = Number(parts.find((p) => p.type === 'month')?.value);
    const d = Number(parts.find((p) => p.type === 'day')?.value);
    const wdStr = parts.find((p) => p.type === 'weekday')?.value ?? '';
    const dayIdx = DAY_SHORT_LABELS.indexOf(wdStr as (typeof DAY_SHORT_LABELS)[number]);
    if (y && m && d && dayIdx >= 0) {
      return {
        year: y,
        month: m,
        day: d,
        dateKey: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        dayOfWeek: dayIdx,
      };
    }
  } catch {
    // Fallback to local date if invalid timezone
  }
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return {
    year: y,
    month: m,
    day: d,
    dateKey: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    dayOfWeek: date.getDay(),
  };
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function zonedDateTimeToIso(
  dateKey: string,
  timeHhMm?: string | null,
  timezone?: string
): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = (timeHhMm || '18:00').split(':').map(Number);
  const targetUtcApprox = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  if (!timezone) {
    return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).toISOString();
  }
  try {
    const getZonedMs = (ts: number) => {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date(ts));
      const num = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
      return Date.UTC(num('year'), num('month') - 1, num('day'), num('hour'), num('minute'), num('second'), 0);
    };
    let candidate = targetUtcApprox;
    for (let i = 0; i < 2; i++) {
      const observed = getZonedMs(candidate);
      candidate += targetUtcApprox - observed;
    }
    return new Date(candidate).toISOString();
  } catch {
    return new Date(targetUtcApprox).toISOString();
  }
}

export function deterministicRepeatTaskId(repeatId: string, dateKey: string): string {
  const input = `${repeatId}:${dateKey}`;
  const seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const words = seeds.map((seed, sIdx) => {
    let h = seed >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i) + ((sIdx + 1) * 31);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  });
  const bytes = new Uint8Array(16);
  for (let w = 0; w < 4; w++) {
    bytes[w * 4 + 0] = (words[w] >>> 24) & 0xff;
    bytes[w * 4 + 1] = (words[w] >>> 16) & 0xff;
    bytes[w * 4 + 2] = (words[w] >>> 8) & 0xff;
    bytes[w * 4 + 3] = words[w] & 0xff;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function isRepeatDueOnDate(
  rule: Pick<TaskRepeat, 'frequency' | 'daysOfWeek' | 'startDate' | 'endDate' | 'paused'>,
  dateKey: string,
  dayOfWeek: number
): boolean {
  if (rule.paused) return false;
  if (dateKey < rule.startDate) return false;
  if (rule.endDate && dateKey > rule.endDate) return false;
  if (rule.frequency === 'daily') return true;
  if (rule.frequency === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
  return rule.daysOfWeek.includes(dayOfWeek);
}

export function formatRepeatSummary(
  frequency: RepeatFrequency | 'never',
  daysOfWeek: number[] = [],
  endDate?: string | null,
  paused = false
): string {
  if (frequency === 'never') return 'Does not repeat';
  let base = 'Every day';
  if (frequency === 'weekdays') {
    base = 'Mon–Fri';
  } else if (frequency === 'custom') {
    const sorted = [...new Set(daysOfWeek)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
    base = sorted.length > 0 ? sorted.map((d) => DAY_SHORT_LABELS[d]).join(', ') : 'Pick days';
  }
  if (paused) return `${base} · Paused`;
  if (endDate) return `${base} · Until ${endDate}`;
  return base;
}

export function generateRepeatInstancesForDate(params: {
  rules: TaskRepeat[];
  existingTasks: Task[];
  userId: string;
  now?: Date;
  timezone?: string;
}): Task[] {
  const { rules, existingTasks, userId, now = new Date(), timezone } = params;
  const seenKeys = new Set<string>();
  for (const t of existingTasks) {
    if (t.repeatId && t.occurrenceDate) {
      seenKeys.add(`${t.repeatId}::${t.occurrenceDate}`);
    }
  }

  const created: Task[] = [];
  for (const rule of rules) {
    const effectiveTz = rule.timezone || timezone;
    const parts = getDatePartsInTimezone(now, effectiveTz);
    if (!isRepeatDueOnDate(rule, parts.dateKey, parts.dayOfWeek)) continue;

    const dedupeKey = `${rule.id}::${parts.dateKey}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const dueAt = zonedDateTimeToIso(parts.dateKey, rule.timeOfDay ?? null, effectiveTz);
    const instance: Task = {
      id: deterministicRepeatTaskId(rule.id, parts.dateKey),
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
      createdAt: now.toISOString(),
      goalId: rule.goalId ?? null,
      repeatId: rule.id,
      occurrenceDate: parts.dateKey,
      updatedAt: now.toISOString(),
    };
    const [processed] = applyAutoUrgency([instance], now);
    created.push(processed);
  }
  return created;
}

export const QUADRANT_META: Record<
  Quadrant,
  {
    code: Quadrant;
    label: string;
    subtitle: string;
    action: string;
    description: string;
    urgent: boolean;
    important: boolean;
  }
> = {
  Q1: {
    code: 'Q1',
    label: 'Do Now',
    subtitle: 'Urgent + Important',
    action: 'Urgent + Important',
    description: 'Crises and deadlines. Act now.',
    urgent: true,
    important: true,
  },
  Q2: {
    code: 'Q2',
    label: 'Schedule',
    subtitle: 'Not Urgent + Important',
    action: 'Not Urgent + Important',
    description: 'Long-term planning and deep work.',
    urgent: false,
    important: true,
  },
  Q3: {
    code: 'Q3',
    label: 'Delegate',
    subtitle: 'Urgent + Not Important',
    action: 'Urgent + Not Important',
    description: 'Hand off or keep it minimal.',
    urgent: true,
    important: false,
  },
  Q4: {
    code: 'Q4',
    label: 'Eliminate',
    subtitle: 'Not Urgent + Not Important',
    action: 'Not Urgent + Not Important',
    description: 'Low-priority tasks. Drop guilt-free.',
    urgent: false,
    important: false,
  },
};

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getWeekStart(reference = new Date()): Date {
  const d = new Date(reference);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function getWeekDateKeys(reference = new Date()): { key: string; label: string; dayNum: number }[] {
  const monday = getWeekStart(reference);
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return labels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    return {
      key: toDateKey(d),
      label,
      dayNum: d.getDate(),
    };
  });
}

export function computeQuadrant(urgent: boolean, important: boolean): Quadrant {
  if (urgent && important) return 'Q1';
  if (!urgent && important) return 'Q2';
  if (urgent && !important) return 'Q3';
  return 'Q4';
}

export function isDueWithin48Hours(dueAt: string | null, now = new Date()): boolean {
  if (!dueAt) return false;
  const dueMs = new Date(dueAt).getTime();
  if (Number.isNaN(dueMs)) return false;
  const diffMs = dueMs - now.getTime();
  return diffMs <= 48 * 60 * 60 * 1000;
}

export function applyAutoUrgency(tasks: Task[], now = new Date()): Task[] {
  return tasks.map((task) => {
    if (task.status === 'done' || task.status === 'skipped' || task.status === 'deleted') return task;
    if (!task.urgent && isDueWithin48Hours(task.dueAt, now)) {
      const nextUrgent = true;
      return {
        ...task,
        urgent: nextUrgent,
        quadrant: computeQuadrant(nextUrgent, task.important),
        autoUrgent: true,
      };
    }
    return task;
  });
}

export function applyMidnightCarryOver(
  tasks: Task[],
  now = new Date(),
  timezone?: string
): Task[] {
  const { dateKey: todayKey } = getDatePartsInTimezone(now, timezone);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startMs = startOfToday.getTime();

  const carriedDueIso = timezone
    ? zonedDateTimeToIso(todayKey, '18:00', timezone)
    : (() => {
        const d = new Date(now);
        d.setHours(18, 0, 0, 0);
        return d.toISOString();
      })();

  const updated = tasks.map((task) => {
    if (task.status !== 'todo' && task.status !== 'carried') return task;

    // Repeating instances NEVER carry over or stack up: unfinished past-day instances close quietly as 'skipped'
    if (task.repeatId) {
      const occDate =
        task.occurrenceDate ||
        (task.dueAt ? getDatePartsInTimezone(new Date(task.dueAt), timezone).dateKey : null);
      if (occDate && occDate < todayKey) {
        return {
          ...task,
          status: 'skipped' as const,
        };
      }
      return task;
    }

    if (!task.dueAt) return task;
    if (timezone) {
      const dueDateKey = getDatePartsInTimezone(new Date(task.dueAt), timezone).dateKey;
      if (dueDateKey < todayKey) {
        return {
          ...task,
          status: 'carried' as const,
          carriedCount: task.carriedCount + 1,
          dueAt: carriedDueIso,
        };
      }
      return task;
    }

    const dueMs = new Date(task.dueAt).getTime();
    if (!Number.isNaN(dueMs) && dueMs < startMs) {
      return {
        ...task,
        status: 'carried' as const,
        carriedCount: task.carriedCount + 1,
        dueAt: carriedDueIso,
      };
    }
    return task;
  });

  return applyAutoUrgency(updated, now);
}

/**
 * Forgiving streak: one missed day does NOT reset the streak to zero.
 * Two consecutive missed days break the streak.
 */
export function calculateForgivingStreak(
  habit: Habit,
  logs: HabitLog[],
  now = new Date()
): number {
  const byDate = new Map<string, number>();
  logs
    .filter((l) => l.habitId === habit.id)
    .forEach((l) => byDate.set(l.date, l.value));

  let streak = 0;
  let consecutiveMisses = 0;
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);

  for (let i = 0; i < 90; i++) {
    const key = toDateKey(cursor);
    const val = byDate.get(key) ?? 0;

    if (val >= habit.targetPerDay) {
      streak += 1;
      consecutiveMisses = 0;
    } else if (i === 0) {
      // Today might still be in progress; do not count today as a miss yet
      cursor.setDate(cursor.getDate() - 1);
      continue;
    } else {
      consecutiveMisses += 1;
      if (consecutiveMisses >= 2) {
        break;
      }
      // Single missed day is forgiven and streak stays intact
    }

    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function calculateDailyScore(params: {
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  reviews: Review[];
  dateKey: string;
}): {
  score: number;
  q2DoneOrPlanned: number;
  habitsMet: number;
  reviewDone: boolean;
} {
  const { tasks, habits, habitLogs, reviews, dateKey } = params;
  // Exclude deleted and skipped repeat instances so quiet skips never punish the day score
  const activeOrDone = tasks.filter((t) => t.status !== 'deleted' && t.status !== 'skipped');
  const doneTasks = activeOrDone.filter((t) => t.status === 'done');
  const q2Tasks = activeOrDone.filter((t) => t.quadrant === 'Q2');
  const q2Done = q2Tasks.filter((t) => t.status === 'done').length;

  // 40 pts for Q2 focus (doing or actively scheduling Q2)
  const q2Pts =
    q2Tasks.length > 0
      ? Math.min(40, Math.round((q2Done / Math.max(1, Math.min(2, q2Tasks.length))) * 30) + 10)
      : 0;

  // 25 pts for overall task completion
  const taskRatio = activeOrDone.length > 0 ? doneTasks.length / activeOrDone.length : 0;
  const taskPts = Math.round(taskRatio * 25);

  // 20 pts for habits today
  const habitsMet = habits.filter((h) => {
    const log = habitLogs.find((l) => l.habitId === h.id && l.date === dateKey);
    return (log?.value ?? 0) >= h.targetPerDay;
  }).length;
  const habitPts = habits.length > 0 ? Math.round((habitsMet / habits.length) * 20) : 0;

  // 15 pts for completing 30-second night review
  const reviewDone = reviews.some((r) => r.date === dateKey);
  const reviewPts = reviewDone ? 15 : 0;

  const score = Math.min(100, Math.max(0, q2Pts + taskPts + habitPts + reviewPts));
  return {
    score,
    q2DoneOrPlanned: q2Tasks.length,
    habitsMet,
    reviewDone,
  };
}

export interface SmartNudge {
  id: string;
  quadrant: Quadrant;
  tone: 'warning' | 'info' | 'danger';
  message: string;
  ctaLabel: string;
  targetRoute: '/matrix' | '/today';
}

export function getSmartNudges(tasks: Task[]): SmartNudge[] {
  const active = tasks.filter((t) => t.status === 'todo' || t.status === 'carried');
  const q1 = active.filter((t) => t.quadrant === 'Q1');
  const q2 = active.filter((t) => t.quadrant === 'Q2');
  const q3 = active.filter((t) => t.quadrant === 'Q3');
  const q4 = active.filter((t) => t.quadrant === 'Q4');

  const nudges: SmartNudge[] = [];

  if (q1.length > 3) {
    nudges.push({
      id: 'q1-crisis',
      quadrant: 'Q1',
      tone: 'danger',
      message: `${q1.length} Do Now tasks. Top 3 shown.`,
      ctaLabel: 'Open Matrix',
      targetRoute: '/matrix',
    });
  }

  if (q2.length === 0) {
    nudges.push({
      id: 'q2-empty',
      quadrant: 'Q2',
      tone: 'info',
      message: 'No Schedule task today.',
      ctaLabel: 'Add task',
      targetRoute: '/today',
    });
  }

  if (q3.length > 0) {
    nudges.push({
      id: 'q3-batch',
      quadrant: 'Q3',
      tone: 'warning',
      message: `${q3.length} Delegate task${q3.length > 1 ? 's' : ''}.`,
      ctaLabel: 'Open Matrix',
      targetRoute: '/matrix',
    });
  }

  if (q4.length > 0) {
    nudges.push({
      id: 'q4-delete',
      quadrant: 'Q4',
      tone: 'info',
      message: `${q4.length} Eliminate item${q4.length > 1 ? 's' : ''}.`,
      ctaLabel: 'Open Matrix',
      targetRoute: '/matrix',
    });
  }

  return nudges;
}

export interface WeeklyReportSummary {
  weekStart: string;
  quadrantPct: Record<Quadrant, number>;
  completionRate: number;
  totalMinutesLogged: number;
  bestDay: { label: string; score: number };
  worstDay: { label: string; score: number };
  dailySeries: {
    day: string;
    q1: number;
    q2: number;
    q3: number;
    q4: number;
    score: number;
    mood: number | null;
    energy: number | null;
  }[];
}

export function calculateLoggedMinutes(timeLogs: TimeLog[], dateKey?: string): number {
  return timeLogs.reduce((acc, log) => {
    const startMs = new Date(log.startedAt).getTime();
    const endMs = new Date(log.endedAt).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) return acc;
    if (dateKey && toDateKey(new Date(startMs)) !== dateKey) return acc;
    const mins = Math.max(1, Math.round((endMs - startMs) / 60000));
    return acc + mins;
  }, 0);
}

function escapeCsvCell(value: string | number | boolean): string {
  const raw = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function tasksToCsv(tasks: Task[]): string {
  const headers = ['id', 'title', 'quadrant', 'status', 'urgent', 'important', 'dueAt', 'estimateMin', 'carriedCount'];
  const rows = tasks.map((t) =>
    [
      escapeCsvCell(t.id),
      escapeCsvCell(t.title),
      escapeCsvCell(t.quadrant),
      escapeCsvCell(t.status),
      t.urgent,
      t.important,
      escapeCsvCell(t.dueAt ?? ''),
      t.estimateMin,
      t.carriedCount,
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function computeWeeklyReport(params: {
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  reviews: Review[];
  timeLogs: TimeLog[];
  now?: Date;
}): WeeklyReportSummary {
  const { tasks, habits, habitLogs, reviews, timeLogs, now = new Date() } = params;
  const weekDays = getWeekDateKeys(now);
  const weekStart = weekDays[0].key;

  const nonDeleted = tasks.filter((t) => t.status !== 'deleted' && t.status !== 'skipped');
  const totalTasks = nonDeleted.length || 1;
  const quadrantCounts: Record<Quadrant, number> = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
  nonDeleted.forEach((t) => {
    quadrantCounts[t.quadrant] += 1;
  });

  const quadrantPct: Record<Quadrant, number> = {
    Q1: Math.round((quadrantCounts.Q1 / totalTasks) * 100),
    Q2: Math.round((quadrantCounts.Q2 / totalTasks) * 100),
    Q3: Math.round((quadrantCounts.Q3 / totalTasks) * 100),
    Q4: Math.round((quadrantCounts.Q4 / totalTasks) * 100),
  };

  const doneCount = nonDeleted.filter((t) => t.status === 'done').length;
  const completionRate = Math.round((doneCount / totalTasks) * 100);

  const totalMinutesLogged = calculateLoggedMinutes(timeLogs);

  const dailySeries = weekDays.map((day) => {
    const habitsDone = habits.filter((h) => {
      const l = habitLogs.find((item) => item.habitId === h.id && item.date === day.key);
      return (l?.value ?? 0) >= h.targetPerDay;
    }).length;
    const review = reviews.find((r) => r.date === day.key);
    const completedOnDay = nonDeleted.filter((t) => {
      if (!t.completedAt) return false;
      const completedDate = new Date(t.completedAt);
      return !Number.isNaN(completedDate.getTime()) && toDateKey(completedDate) === day.key;
    });
    const dayScore = Math.min(
      100,
      completedOnDay.length * 18 +
        (habits.length > 0 ? Math.round((habitsDone / habits.length) * 35) : 0) +
        (review ? 20 : 0)
    );

    return {
      day: day.label,
      q1: completedOnDay.filter((t) => t.quadrant === 'Q1').length,
      q2: completedOnDay.filter((t) => t.quadrant === 'Q2').length,
      q3: completedOnDay.filter((t) => t.quadrant === 'Q3').length,
      q4: completedOnDay.filter((t) => t.quadrant === 'Q4').length,
      score: dayScore,
      mood: review?.mood ?? null,
      energy: review?.energy ?? null,
    };
  });

  const sortedByScore = [...dailySeries].sort((a, b) => b.score - a.score);
  const bestDay = { label: sortedByScore[0].day, score: sortedByScore[0].score };
  const worstDay = {
    label: sortedByScore[sortedByScore.length - 1].day,
    score: sortedByScore[sortedByScore.length - 1].score,
  };

  return {
    weekStart,
    quadrantPct,
    completionRate,
    totalMinutesLogged,
    bestDay,
    worstDay,
    dailySeries,
  };
}

export function getDateKeyInTimezone(date: Date, timezone?: string): string {
  if (!timezone) return toDateKey(date);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local date if timezone string is unsupported
  }
  return toDateKey(date);
}

export function computeOverloadSummary(tasks: Task[], availableHours: number): {
  plannedMinutes: number;
  availableMinutes: number;
  isOverloaded: boolean;
  suggestedMoves: Task[];
} {
  const active = tasks.filter((t) => t.status === 'todo' || t.status === 'carried');
  const plannedMinutes = active.reduce((sum, t) => sum + t.estimateMin, 0);
  const availableMinutes = Math.max(60, Math.round(availableHours * 60));
  const isOverloaded = plannedMinutes > availableMinutes;

  // Suggest Q4 then Q3 then lowest-urgency Q2 tasks to defer
  const suggestedMoves = [...active]
    .filter((t) => t.quadrant === 'Q4' || t.quadrant === 'Q3')
    .slice(0, 3);

  return { plannedMinutes, availableMinutes, isOverloaded, suggestedMoves };
}

export interface EstimateInsight {
  sampleCount: number;
  averageRatio: number;
  categoryLabel: string;
  suggestionText: string;
}

export function computeEstimateAccuracy(tasks: Task[], timeLogs: TimeLog[]): EstimateInsight | null {
  const minutesByTask = new Map<string, number>();
  for (const log of timeLogs) {
    const startMs = new Date(log.startedAt).getTime();
    const endMs = new Date(log.endedAt).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) continue;
    const mins = Math.max(1, Math.round((endMs - startMs) / 60000));
    minutesByTask.set(log.taskId, (minutesByTask.get(log.taskId) ?? 0) + mins);
  }

  const ratios: { ratio: number; category: string }[] = [];
  for (const task of tasks) {
    const actual = minutesByTask.get(task.id);
    if (!actual || task.estimateMin <= 0) continue;
    ratios.push({
      ratio: actual / task.estimateMin,
      category: task.category || 'task',
    });
  }

  if (ratios.length === 0) return null;

  const avg = Number(
    (ratios.reduce((sum, item) => sum + item.ratio, 0) / ratios.length).toFixed(1)
  );
  const topCat = ratios[0].category;
  const label = topCat === 'assignment' ? 'Assignments' : 'Focused tasks';

  let suggestionText = `${label}: ${avg}x match. Keep buffer.`;
  if (avg >= 1.25) {
    suggestionText = `${label} take ${avg}x longer. Multiply estimates.`;
  } else if (avg <= 0.75) {
    suggestionText = `${label}: ${avg}x estimate. Shorten blocks.`;
  }

  return {
    sampleCount: ratios.length,
    averageRatio: avg,
    categoryLabel: label,
    suggestionText,
  };
}

export interface RealDataInsightCard {
  id: string;
  title: string;
  detail: string;
  tone: 'positive' | 'caution' | 'neutral';
}

export function computeRealInsights(params: {
  tasks: Task[];
  sleepLogs: SleepLog[];
  timeLogs: TimeLog[];
  reviews: Review[];
  goals: Goal[];
}): {
  enoughData: boolean;
  daysTracked: number;
  requiredDays: number;
  cards: RealDataInsightCard[];
} {
  const { tasks, sleepLogs, timeLogs, reviews, goals } = params;
  const uniqueDates = new Set<string>();
  sleepLogs.forEach((s) => uniqueDates.add(s.date));
  reviews.forEach((r) => uniqueDates.add(r.date));
  tasks.forEach((t) => {
    if (t.completedAt) uniqueDates.add(toDateKey(new Date(t.completedAt)));
  });

  const daysTracked = uniqueDates.size;
  const requiredDays = 5;
  if (daysTracked < requiredDays) {
    return { enoughData: false, daysTracked, requiredDays, cards: [] };
  }

  const cards: RealDataInsightCard[] = [];

  // 1. Sleep before 23:00 vs completion count (only if both buckets exist)
  if (sleepLogs.length >= 3) {
    const doneByDate = new Map<string, number>();
    tasks.forEach((t) => {
      if (t.status === 'done' && t.completedAt) {
        const k = toDateKey(new Date(t.completedAt));
        doneByDate.set(k, (doneByDate.get(k) ?? 0) + 1);
      }
    });
    const earlyDays = sleepLogs.filter((s) => s.bedtime < '23:00');
    const lateDays = sleepLogs.filter((s) => s.bedtime >= '23:00');
    if (earlyDays.length > 0 && lateDays.length > 0) {
      const earlyAvg =
        earlyDays.reduce((sum, s) => sum + (doneByDate.get(s.date) ?? 0), 0) / earlyDays.length;
      const lateAvg =
        lateDays.reduce((sum, s) => sum + (doneByDate.get(s.date) ?? 0), 0) / lateDays.length;
      cards.push({
        id: 'sleep-correlation',
        title:
          earlyAvg >= lateAvg
            ? 'Earlier sleep helps'
            : 'Late nights slow pace',
        detail: `${earlyAvg.toFixed(1)} vs ${lateAvg.toFixed(1)} tasks done/day.`,
        tone: earlyAvg >= lateAvg ? 'positive' : 'caution',
      });
    }
  }

  // 2. Morning vs afternoon Q2 completion timing
  const q2DoneHours = tasks
    .filter((t) => t.quadrant === 'Q2' && t.status === 'done' && t.completedAt)
    .map((t) => new Date(t.completedAt!).getHours())
    .filter((h) => !Number.isNaN(h));
  if (q2DoneHours.length > 0) {
    const morningCount = q2DoneHours.filter((h) => h < 12).length;
    cards.push({
      id: 'q2-timing',
      title:
        morningCount >= q2DoneHours.length / 2
          ? 'Morning Schedule peak'
          : 'Afternoon Schedule peak',
      detail: `${morningCount}/${q2DoneHours.length} done before noon.`,
      tone: 'positive',
    });
  }

  // 3. Non-academic goal neglect check
  if (goals.length > 0) {
    const activeLinked = tasks.filter(
      (t) => t.goalId && (t.status === 'todo' || t.status === 'carried' || t.status === 'done')
    );
    const unlinkedGoals = goals.filter((g) => !activeLinked.some((t) => t.goalId === g.id));
    if (unlinkedGoals.length > 0) {
      cards.push({
        id: 'goal-neglect',
        title: `${unlinkedGoals.length} unlinked goal${unlinkedGoals.length > 1 ? 's' : ''}`,
        detail: `Add a Schedule block for "${unlinkedGoals[0].title}".`,
        tone: 'caution',
      });
    }
  }

  // 4. Focus distractions summary from real timeLogs
  const totalDistractions = timeLogs.reduce((sum, l) => sum + (l.distractedCount ?? 0), 0);
  if (timeLogs.length > 0) {
    cards.push({
      id: 'focus-distractions',
      title: `${timeLogs.length} focus log${timeLogs.length > 1 ? 's' : ''}`,
      detail:
        totalDistractions > 0
          ? `${totalDistractions} distraction tap${totalDistractions > 1 ? 's' : ''} logged.`
          : 'Zero distractions logged.',
      tone: totalDistractions > 3 ? 'caution' : 'positive',
    });
  }

  return { enoughData: cards.length > 0, daysTracked, requiredDays, cards };
}

export interface SyllabusProgressStats {
  total: number;
  done: number;
  learning: number;
  revise: number;
  notStarted: number;
  percent: number;
}

export interface ExamPaceStats {
  status: 'no_date' | 'passed' | 'today' | 'upcoming';
  daysLeft: number;
  topicsPerDay: number;
}

/** Splits pasted/typed syllabus lines into clean topic titles (one per line). */
export function parseSyllabusTopicLines(raw: string): string[] {
  const out: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const cleaned = line
      .trim()
      .replace(/^([-*•]|\d+[.)])\s+/, '')
      .trim()
      .slice(0, 200);
    if (cleaned) {
      out.push(cleaned);
    }
  }
  return out;
}

export function computeSyllabusProgress(
  topics: readonly { status: SyllabusTopicStatus }[]
): SyllabusProgressStats {
  let done = 0;
  let learning = 0;
  let revise = 0;
  let notStarted = 0;
  for (const t of topics) {
    if (t.status === 'done') done += 1;
    else if (t.status === 'learning') learning += 1;
    else if (t.status === 'revise') revise += 1;
    else notStarted += 1;
  }
  const total = topics.length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, learning, revise, notStarted, percent };
}

export function computeExamPace(
  examDate: string | null,
  remainingTopics: number,
  todayDateKey: string
): ExamPaceStats {
  if (!examDate) {
    return { status: 'no_date', daysLeft: 0, topicsPerDay: 0 };
  }
  const [ey, em, ed] = examDate.split('-').map(Number);
  const [ty, tm, td] = todayDateKey.split('-').map(Number);
  if (!ey || !em || !ed || !ty || !tm || !td) {
    return { status: 'no_date', daysLeft: 0, topicsPerDay: 0 };
  }
  const examUtc = Date.UTC(ey, em - 1, ed);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const daysLeft = Math.round((examUtc - todayUtc) / 86_400_000);
  const safeRemaining = Math.max(0, remainingTopics);

  if (daysLeft < 0) {
    return { status: 'passed', daysLeft, topicsPerDay: safeRemaining };
  }
  if (daysLeft === 0) {
    return { status: 'today', daysLeft: 0, topicsPerDay: safeRemaining };
  }
  const topicsPerDay =
    safeRemaining === 0 ? 0 : Math.max(0.1, Math.ceil((safeRemaining / daysLeft) * 10) / 10);
  return { status: 'upcoming', daysLeft, topicsPerDay };
}
