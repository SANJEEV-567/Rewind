import {
  Goal,
  Habit,
  HabitLog,
  Quadrant,
  Review,
  SleepLog,
  Task,
  TimeLog,
} from '../types/rewind.js';

export const QUADRANT_META: Record<
  Quadrant,
  {
    code: Quadrant;
    label: string;
    action: string;
    description: string;
    urgent: boolean;
    important: boolean;
  }
> = {
  Q1: {
    code: 'Q1',
    label: 'Do now',
    action: 'Urgent + Important',
    description: 'Deadlines and crisis work. Cap at 3 focus items today.',
    urgent: true,
    important: true,
  },
  Q2: {
    code: 'Q2',
    label: 'Schedule',
    action: 'Important, not urgent',
    description: 'Deep study, projects, and health. High-leverage planning.',
    urgent: false,
    important: true,
  },
  Q3: {
    code: 'Q3',
    label: 'Minimize or delegate',
    action: 'Urgent, not important',
    description: 'Interruptions and low-value pings. Batch or skip.',
    urgent: true,
    important: false,
  },
  Q4: {
    code: 'Q4',
    label: 'Delete',
    action: 'Neither urgent nor important',
    description: 'Busywork and distractions. Drop guilt-free.',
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

export function getWeekStart(reference = new Date()): Date {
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
    if (task.status === 'done' || task.status === 'deleted') return task;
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

export function applyMidnightCarryOver(tasks: Task[], now = new Date()): Task[] {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startMs = startOfToday.getTime();

  const carriedDue = new Date(now);
  carriedDue.setHours(18, 0, 0, 0);

  const updated = tasks.map((task) => {
    if (task.status !== 'todo' && task.status !== 'carried') return task;
    if (!task.dueAt) return task;
    const dueMs = new Date(task.dueAt).getTime();
    if (!Number.isNaN(dueMs) && dueMs < startMs) {
      return {
        ...task,
        status: 'carried' as const,
        carriedCount: task.carriedCount + 1,
        dueAt: carriedDue.toISOString(),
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
  const activeOrDone = tasks.filter((t) => t.status !== 'deleted');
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
      message: `Crisis mode (${q1.length} urgent tasks). Plan Q2 earlier next time; only 3 Do now items show by default.`,
      ctaLabel: 'Review Matrix',
      targetRoute: '/matrix',
    });
  }

  if (q2.length === 0) {
    nudges.push({
      id: 'q2-empty',
      quadrant: 'Q2',
      tone: 'info',
      message: 'No Q2 tasks scheduled. Block one important non-urgent task today to prevent tomorrow’s panic.',
      ctaLabel: 'Add Q2 Task',
      targetRoute: '/today',
    });
  }

  if (q3.length > 0) {
    nudges.push({
      id: 'q3-batch',
      quadrant: 'Q3',
      tone: 'warning',
      message: `${q3.length} Q3 interruption${q3.length > 1 ? 's' : ''} waiting. Can you batch or skip this?`,
      ctaLabel: 'Open Q3',
      targetRoute: '/matrix',
    });
  }

  if (q4.length > 0) {
    nudges.push({
      id: 'q4-delete',
      quadrant: 'Q4',
      tone: 'info',
      message: `${q4.length} Q4 distraction${q4.length > 1 ? 's' : ''} sitting in your list. Delete this?`,
      ctaLabel: 'Clean Q4',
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

  const nonDeleted = tasks.filter((t) => t.status !== 'deleted');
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

  let suggestionText = `${label} closely match your estimates (${avg}x). Keep blocking realistic cushions.`;
  if (avg >= 1.25) {
    suggestionText = `${label} usually take you ${avg}x your estimate. Try multiplying future estimates by ${avg}x.`;
  } else if (avg <= 0.75) {
    suggestionText = `${label} take you ${avg}x of your estimate — you can tighten time blocks slightly.`;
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
            ? 'Earlier bedtimes boost task completion'
            : 'Late nights correlate with fewer finished tasks',
        detail: `You average ${earlyAvg.toFixed(1)} completed tasks after sleeping before 11:00 PM vs ${lateAvg.toFixed(1)} on later nights.`,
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
          ? 'You complete most Q2 tasks in the morning'
          : 'Your Q2 deep work lands in the afternoon or evening',
      detail: `${morningCount} of ${q2DoneHours.length} completed Q2 tasks were finished before noon.`,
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
        title: `${unlinkedGoals.length} personal goal${unlinkedGoals.length > 1 ? 's have' : ' has'} no Q2 tasks yet`,
        detail: `"${unlinkedGoals[0].title}" has no linked Q2 blocks. Add one 30m Q2 task so exams do not crowd it out.`,
        tone: 'caution',
      });
    }
  }

  // 4. Focus distractions summary from real timeLogs
  const totalDistractions = timeLogs.reduce((sum, l) => sum + (l.distractedCount ?? 0), 0);
  if (timeLogs.length > 0) {
    cards.push({
      id: 'focus-distractions',
      title: `${timeLogs.length} focus session${timeLogs.length > 1 ? 's' : ''} logged`,
      detail:
        totalDistractions > 0
          ? `Recorded ${totalDistractions} distraction tap${totalDistractions > 1 ? 's' : ''} across sessions. Try placing your phone across the room during Q2 blocks.`
          : 'Zero distractions logged across your focus blocks so far.',
      tone: totalDistractions > 3 ? 'caution' : 'positive',
    });
  }

  return { enoughData: cards.length > 0, daysTracked, requiredDays, cards };
}
