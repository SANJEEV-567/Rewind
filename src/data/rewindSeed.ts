import { applyMidnightCarryOver, getWeekDateKeys, toDateKey } from '../lib/rewindLogic.js';
import { Goal, RewindStoreState, SleepLog, Task } from '../types/rewind.js';

export function createInitialRewindState(now = new Date()): RewindStoreState {
  const userId = 'demo-student-01';
  const todayKey = toDateKey(now);
  const week = getWeekDateKeys(now);

  const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600 * 1000).toISOString();
  const daysAgo = (d: number) => {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - d);
    return dt.toISOString();
  };
  const dayKeyOffset = (d: number) => {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - d);
    return toDateKey(dt);
  };

  const goals: Goal[] = [
    {
      id: 'goal-portfolio',
      userId,
      title: 'Ship full-stack portfolio API',
      category: 'projects',
      weeklyTargetHours: 4,
      createdAt: daysAgo(14),
    },
    {
      id: 'goal-strength',
      userId,
      title: '3x weekly strength & mobility',
      category: 'fitness',
      weeklyTargetHours: 3,
      createdAt: daysAgo(14),
    },
    {
      id: 'goal-guitar',
      userId,
      title: 'Practice acoustic fingerstyle (20m)',
      category: 'hobbies',
      weeklyTargetHours: 1.5,
      createdAt: daysAgo(10),
    },
  ];

  const rawTasks: Task[] = [
    {
      id: 'task-dbms',
      userId,
      title: 'Submit DBMS assignment',
      notes: 'Normalize ER schema to 3NF and export lab PDF.',
      urgent: true,
      important: true,
      quadrant: 'Q1',
      dueAt: hoursFromNow(5),
      estimateMin: 60,
      status: 'todo',
      carriedCount: 0,
      completedAt: null,
      createdAt: daysAgo(2),
      plannedStart: '09:00',
      category: 'assignment',
    },
    {
      id: 'task-os-viva',
      userId,
      title: 'Revise OS Lab 4 concurrency notes',
      notes: 'Mutex vs semaphore deadlock edge cases.',
      urgent: true,
      important: true,
      quadrant: 'Q1',
      dueAt: hoursFromNow(16),
      estimateMin: 45,
      status: 'carried',
      carriedCount: 1,
      completedAt: null,
      createdAt: daysAgo(3),
      plannedStart: '11:00',
      category: 'study',
    },
    {
      id: 'task-internship',
      userId,
      title: 'Draft summer internship resume',
      notes: 'Add latency benchmarks from full-stack API project.',
      urgent: false,
      important: true,
      quadrant: 'Q2',
      dueAt: hoursFromNow(96),
      estimateMin: 50,
      status: 'todo',
      carriedCount: 0,
      completedAt: null,
      createdAt: daysAgo(1),
      plannedStart: '14:00',
      goalId: 'goal-portfolio',
      category: 'project',
    },
    {
      id: 'task-system-design',
      userId,
      title: 'Outline System Design seminar slides',
      notes: 'Sketch caching and rate-limiter diagram.',
      urgent: false,
      important: true,
      quadrant: 'Q2',
      dueAt: hoursFromNow(120),
      estimateMin: 40,
      status: 'todo',
      carriedCount: 0,
      completedAt: null,
      createdAt: daysAgo(2),
      category: 'study',
    },
    {
      id: 'task-algorithms-done',
      userId,
      title: 'Solve 2 dynamic programming practice problems',
      notes: 'Completed knapsack variations before lecture.',
      urgent: false,
      important: true,
      quadrant: 'Q2',
      dueAt: hoursFromNow(2),
      estimateMin: 35,
      status: 'done',
      carriedCount: 0,
      completedAt: hoursFromNow(-2),
      createdAt: daysAgo(1),
      goalId: 'goal-portfolio',
      category: 'study',
    },
    {
      id: 'task-club-email',
      userId,
      title: 'Reply to club event logistics email',
      notes: 'Confirm AV mic setup with student affairs.',
      urgent: true,
      important: false,
      quadrant: 'Q3',
      dueAt: hoursFromNow(8),
      estimateMin: 15,
      status: 'todo',
      carriedCount: 0,
      completedAt: null,
      createdAt: daysAgo(1),
      category: 'errand',
    },
    {
      id: 'task-screenshots',
      userId,
      title: 'Clean up desktop lecture screenshots',
      notes: 'Archive or delete last month clutter.',
      urgent: false,
      important: false,
      quadrant: 'Q4',
      dueAt: hoursFromNow(168),
      estimateMin: 15,
      status: 'todo',
      carriedCount: 0,
      completedAt: null,
      createdAt: daysAgo(4),
      category: 'other',
    },
  ];

  const habits = [
    { id: 'hab-water', userId, name: 'Drink 2.5L water', targetPerDay: 3, createdAt: daysAgo(14) },
    { id: 'hab-workout', userId, name: 'Workout / brisk walk (30m)', targetPerDay: 1, createdAt: daysAgo(14) },
    { id: 'hab-read', userId, name: 'Read 15 pages', targetPerDay: 1, createdAt: daysAgo(14) },
    { id: 'hab-sleep', userId, name: 'Sleep before 11:30 PM', targetPerDay: 1, createdAt: daysAgo(10) },
  ];

  const habitLogs = [
    { id: 'hl-1', habitId: 'hab-water', userId, date: week[0].key, value: 3 },
    { id: 'hl-2', habitId: 'hab-water', userId, date: week[1].key, value: 3 },
    { id: 'hl-3', habitId: 'hab-water', userId, date: week[2].key, value: 2 },
    { id: 'hl-4', habitId: 'hab-water', userId, date: week[3].key, value: 3 },
    { id: 'hl-5', habitId: 'hab-read', userId, date: week[0].key, value: 1 },
    { id: 'hl-6', habitId: 'hab-read', userId, date: week[1].key, value: 1 },
    { id: 'hl-7', habitId: 'hab-read', userId, date: week[3].key, value: 1 },
    { id: 'hl-8', habitId: 'hab-workout', userId, date: week[1].key, value: 1 },
    { id: 'hl-9', habitId: 'hab-workout', userId, date: week[2].key, value: 1 },
    { id: 'hl-10', habitId: 'hab-sleep', userId, date: week[0].key, value: 1 },
    { id: 'hl-11', habitId: 'hab-sleep', userId, date: week[2].key, value: 1 },
  ];

  const sleepLogs: SleepLog[] = [
    { id: 'sl-1', userId, date: dayKeyOffset(5), bedtime: '22:45', hours: 7.5 },
    { id: 'sl-2', userId, date: dayKeyOffset(4), bedtime: '22:30', hours: 8 },
    { id: 'sl-3', userId, date: dayKeyOffset(3), bedtime: '23:45', hours: 6.5 },
    { id: 'sl-4', userId, date: dayKeyOffset(2), bedtime: '22:50', hours: 7.5 },
    { id: 'sl-5', userId, date: dayKeyOffset(1), bedtime: '23:20', hours: 7 },
  ];

  const reviews = [
    {
      id: 'rev-mon',
      userId,
      date: week[0].key,
      mood: 4,
      energy: 4,
      wentWell: 'Started DBMS normalization before midnight.',
      didnt: 'Checked group chat every 15 minutes during study.',
      fix: 'Leave phone across the room during 45m focus blocks.',
      q2WatchTaskId: 'task-internship',
      createdAt: daysAgo(3),
    },
    {
      id: 'rev-tue',
      userId,
      date: week[1].key,
      mood: 5,
      energy: 4,
      wentWell: 'Finished DP problems early and hit 3L water.',
      didnt: 'Skipped evening stretch after lab.',
      fix: 'Stretch right after brushing teeth.',
      q2WatchTaskId: 'task-system-design',
      createdAt: daysAgo(2),
    },
    {
      id: 'rev-wed',
      userId,
      date: week[2].key,
      mood: 3,
      energy: 3,
      wentWell: 'Blocked Q2 resume time on calendar.',
      didnt: 'Got pulled into Q3 club logistics.',
      fix: 'Reply to Q3 emails only at 5 PM.',
      q2WatchTaskId: 'task-internship',
      createdAt: daysAgo(1),
    },
  ];

  const timeLogs = [
    {
      id: 'tl-1',
      taskId: 'task-algorithms-done',
      userId,
      startedAt: hoursFromNow(-3),
      endedAt: hoursFromNow(-2.15),
      distractedCount: 0,
    },
    {
      id: 'tl-2',
      taskId: 'task-dbms',
      userId,
      startedAt: hoursFromNow(-1.5),
      endedAt: hoursFromNow(-1),
      distractedCount: 1,
    },
  ];

  return {
    profile: {
      id: userId,
      name: 'Aarav Mehta',
      email: 'aarav.mehta@campus.edu',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      theme: 'light',
      createdAt: daysAgo(21),
      pushEnabled: false,
      analyticsConsent: false,
      onboardingCompleted: true,
      primaryGoal: 'study',
      reviewReminderTime: '21:30',
      dailyAvailableHours: 6,
      quietHoursStart: '22:30',
      quietHoursEnd: '07:00',
      top3TaskIds: ['task-dbms', 'task-os-viva', 'task-internship'],
      pomodoroFocusMin: 25,
      pomodoroShortBreakMin: 5,
      pomodoroLongBreakMin: 15,
      pomodoroSessionsBeforeLong: 4,
      pomodoroAutoStartBreaks: false,
      pomodoroAutoStartNext: false,
      pomodoroSoundEnabled: true,
      pomodoroSoundVolume: 70,
    },
    authenticated: true,
    tasks: applyMidnightCarryOver(rawTasks, now),
    habits,
    habitLogs,
    sleepLogs,
    goals,
    timeLogs,
    reviews,
    lastCarryOverDate: todayKey,
    pendingSyncCount: 0,
    cachedWeeklyInsight: null,
  };
}
