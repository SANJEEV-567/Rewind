import { describe, expect, it } from 'vitest';
import {
  applyAutoUrgency,
  applyMidnightCarryOver,
  calculateDailyScore,
  calculateForgivingStreak,
  computeExamPace,
  computeQuadrant,
  computeSyllabusProgress,
  formatRepeatSummary,
  generateRepeatInstancesForDate,
  getDatePartsInTimezone,
  isRepeatDueOnDate,
  parseSyllabusTopicLines,
  toDateKey,
} from './rewindLogic';
import { Habit, HabitLog, Task, TaskRepeat } from '../types/rewind';

describe('REWIND Core Logic', () => {
  it('assigns Eisenhower quadrants accurately from urgent and important flags', () => {
    expect(computeQuadrant(true, true)).toBe('Q1');
    expect(computeQuadrant(false, true)).toBe('Q2');
    expect(computeQuadrant(true, false)).toBe('Q3');
    expect(computeQuadrant(false, false)).toBe('Q4');
  });

  it('auto-promotes tasks due within 48 hours to urgent', () => {
    const now = new Date('2026-12-06T10:00:00.000Z');
    const tasks: Task[] = [
      {
        id: 't1',
        userId: 'u1',
        title: 'Submit DBMS assignment',
        notes: '',
        urgent: false,
        important: true,
        quadrant: 'Q2',
        dueAt: '2026-12-07T18:00:00.000Z', // 32h away
        estimateMin: 45,
        status: 'todo',
        carriedCount: 0,
        completedAt: null,
        createdAt: now.toISOString(),
      },
      {
        id: 't2',
        userId: 'u1',
        title: 'Draft summer internship resume',
        notes: '',
        urgent: false,
        important: true,
        quadrant: 'Q2',
        dueAt: '2026-12-11T18:00:00.000Z', // 5+ days away
        estimateMin: 60,
        status: 'todo',
        carriedCount: 0,
        completedAt: null,
        createdAt: now.toISOString(),
      },
    ];

    const updated = applyAutoUrgency(tasks, now);
    expect(updated[0].urgent).toBe(true);
    expect(updated[0].quadrant).toBe('Q1');
    expect(updated[0].autoUrgent).toBe(true);

    expect(updated[1].urgent).toBe(false);
    expect(updated[1].quadrant).toBe('Q2');
  });

  it('carries over overdue tasks at midnight without marking them failed', () => {
    const now = new Date(2026, 11, 6, 8, 0, 0); // Dec 6, 2026
    const yesterday = new Date(2026, 11, 5, 19, 0, 0);

    const tasks: Task[] = [
      {
        id: 't-overdue',
        userId: 'u1',
        title: 'Revise OS Lab viva',
        notes: '',
        urgent: false,
        important: true,
        quadrant: 'Q2',
        dueAt: yesterday.toISOString(),
        estimateMin: 30,
        status: 'todo',
        carriedCount: 0,
        completedAt: null,
        createdAt: yesterday.toISOString(),
      },
    ];

    const carried = applyMidnightCarryOver(tasks, now);
    expect(carried[0].status).toBe('carried');
    expect(carried[0].carriedCount).toBe(1);
    expect(carried[0].urgent).toBe(true);
    expect(carried[0].quadrant).toBe('Q1');
  });

  it('keeps forgiving habit streak intact across a single missed day and breaks on two consecutive misses', () => {
    const habit: Habit = {
      id: 'h1',
      userId: 'u1',
      name: 'Read 15 pages',
      targetPerDay: 1,
      createdAt: '2026-11-01T00:00:00.000Z',
    };

    const today = new Date(2026, 11, 6, 12, 0, 0);
    const dayOffset = (offset: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() - offset);
      return toDateKey(d);
    };

    // Completed 1, 3, 4 days ago (missed 2 days ago — single miss forgiven!)
    const logsForgiven: HabitLog[] = [
      { id: '1', habitId: 'h1', userId: 'u1', date: dayOffset(1), value: 1 },
      { id: '2', habitId: 'h1', userId: 'u1', date: dayOffset(3), value: 1 },
      { id: '3', habitId: 'h1', userId: 'u1', date: dayOffset(4), value: 1 },
    ];
    expect(calculateForgivingStreak(habit, logsForgiven, today)).toBe(3);

    // Missed 2 and 3 days ago (2 consecutive misses break streak)
    const logsBroken: HabitLog[] = [
      { id: '1', habitId: 'h1', userId: 'u1', date: dayOffset(1), value: 1 },
      { id: '4', habitId: 'h1', userId: 'u1', date: dayOffset(4), value: 1 },
    ];
    expect(calculateForgivingStreak(habit, logsBroken, today)).toBe(1);

    // New day rolls over with 0 logged for today while yesterday's streak stays intact
    const nextDay = new Date(today);
    nextDay.setDate(nextDay.getDate() + 1);
    const nextDayKey = toDateKey(nextDay);
    const yesterdayOnlyLogs: HabitLog[] = [
      { id: '1', habitId: 'h1', userId: 'u1', date: dayOffset(0), value: 1 },
      { id: '2', habitId: 'h1', userId: 'u1', date: dayOffset(1), value: 1 },
    ];
    expect(yesterdayOnlyLogs.find((l) => l.date === nextDayKey)).toBeUndefined();
    expect(calculateForgivingStreak(habit, yesterdayOnlyLogs, nextDay)).toBe(2);
  });

  it('computes daily score bounded between 0 and 100', () => {
    const todayKey = '2026-12-06';
    const result = calculateDailyScore({
      tasks: [
        {
          id: 't1',
          userId: 'u1',
          title: 'Plan semester',
          notes: '',
          urgent: false,
          important: true,
          quadrant: 'Q2',
          dueAt: null,
          estimateMin: 30,
          status: 'done',
          carriedCount: 0,
          completedAt: `${todayKey}T10:00:00.000Z`,
          createdAt: `${todayKey}T08:00:00.000Z`,
        },
      ],
      habits: [{ id: 'h1', userId: 'u1', name: 'Water', targetPerDay: 1, createdAt: '' }],
      habitLogs: [{ id: 'hl1', habitId: 'h1', userId: 'u1', date: todayKey, value: 1 }],
      reviews: [
        {
          id: 'r1',
          userId: 'u1',
          date: todayKey,
          mood: 5,
          energy: 4,
          wentWell: 'Focused',
          didnt: '',
          fix: '',
          createdAt: '',
        },
      ],
      dateKey: todayKey,
    });

    expect(result.score).toBe(100);
    expect(result.reviewDone).toBe(true);
    expect(result.habitsMet).toBe(1);
  });

  it('triggers smart nudges for Q1 crisis mode, missing Q2, Q3, and Q4 tasks', async () => {
    const { getSmartNudges, computeWeeklyReport, calculateLoggedMinutes, tasksToCsv, toDateKey } =
      await import('./rewindLogic');
    const baseTask = (id: string, quadrant: 'Q1' | 'Q2' | 'Q3' | 'Q4', status: 'todo' | 'done' = 'todo'): Task => ({
      id,
      userId: 'u1',
      title: `Task ${id}`,
      notes: '',
      urgent: quadrant === 'Q1' || quadrant === 'Q3',
      important: quadrant === 'Q1' || quadrant === 'Q2',
      quadrant,
      dueAt: null,
      estimateMin: 30,
      status,
      carriedCount: 0,
      completedAt: status === 'done' ? '2026-12-06T12:00:00.000Z' : null,
      createdAt: '2026-12-06T08:00:00.000Z',
    });

    const crisisTasks = [
      baseTask('1', 'Q1'),
      baseTask('2', 'Q1'),
      baseTask('3', 'Q1'),
      baseTask('4', 'Q1'),
      baseTask('5', 'Q3'),
      baseTask('6', 'Q4'),
    ];

    const nudges = getSmartNudges(crisisTasks);
    expect(nudges.some((n) => n.id === 'q1-crisis')).toBe(true);
    expect(nudges.some((n) => n.id === 'q2-empty')).toBe(true);
    expect(nudges.some((n) => n.id === 'q3-batch')).toBe(true);
    expect(nudges.some((n) => n.id === 'q4-delete')).toBe(true);

    const report = computeWeeklyReport({
      tasks: [baseTask('1', 'Q1', 'done'), baseTask('2', 'Q2', 'done'), baseTask('3', 'Q2', 'todo')],
      habits: [],
      habitLogs: [],
      reviews: [],
      timeLogs: [
        {
          id: 'tl-1',
          taskId: '2',
          userId: 'u1',
          startedAt: '2026-12-06T10:00:00.000Z',
          endedAt: '2026-12-06T10:45:00.000Z',
        },
      ],
      now: new Date('2026-12-06T12:00:00.000Z'),
    });

    expect(report.completionRate).toBe(67);
    expect(report.totalMinutesLogged).toBe(45);
    expect(report.quadrantPct.Q2).toBe(67);

    // Regression: calculateLoggedMinutes ignores invalid timestamps and filters by local date
    const validKey = toDateKey(new Date('2026-12-06T10:00:00.000Z'));
    expect(
      calculateLoggedMinutes(
        [
          {
            id: 'tl-valid',
            taskId: '2',
            userId: 'u1',
            startedAt: '2026-12-06T10:00:00.000Z',
            endedAt: '2026-12-06T10:30:00.000Z',
          },
          {
            id: 'tl-bad',
            taskId: '2',
            userId: 'u1',
            startedAt: 'not-a-date',
            endedAt: '2026-12-06T10:30:00.000Z',
          },
        ],
        validKey
      )
    ).toBe(30);

    // Regression: computeWeeklyReport matches completedAt using local toDateKey
    const localLateNight = new Date(2026, 11, 5, 23, 55, 0); // Dec 5 local
    const weeklyWithLocalBoundary = computeWeeklyReport({
      tasks: [
        {
          ...baseTask('local-1', 'Q2', 'done'),
          completedAt: localLateNight.toISOString(),
        },
      ],
      habits: [],
      habitLogs: [],
      reviews: [],
      timeLogs: [],
      now: new Date(2026, 11, 6, 12, 0, 0),
    });
    const satEntry = weeklyWithLocalBoundary.dailySeries.find((d) => d.day === 'Sat');
    expect(satEntry?.q2).toBe(1);

    // Regression: tasksToCsv neutralizes spreadsheet formula prefixes
    const csv = tasksToCsv([
      {
        ...baseTask('csv-1', 'Q1'),
        title: '=SUM(A1:A2)',
      },
    ]);
    expect(csv).toContain(`"'=SUM(A1:A2)"`);
  });

  it('computes overload warnings and estimate accuracy honestly', async () => {
    const { computeOverloadSummary, computeEstimateAccuracy } =
      await import('./rewindLogic');

    const tasks: Task[] = [
      {
        id: 'a1',
        userId: 'u1',
        title: 'DBMS lab',
        notes: '',
        urgent: true,
        important: true,
        quadrant: 'Q1',
        dueAt: null,
        estimateMin: 60,
        status: 'done',
        carriedCount: 0,
        completedAt: '2026-12-06T09:00:00.000Z',
        createdAt: '2026-12-06T07:00:00.000Z',
        category: 'assignment',
      },
      {
        id: 'a2',
        userId: 'u1',
        title: 'Clean screenshots',
        notes: '',
        urgent: false,
        important: false,
        quadrant: 'Q4',
        dueAt: null,
        estimateMin: 360,
        status: 'todo',
        carriedCount: 0,
        completedAt: null,
        createdAt: '2026-12-06T07:00:00.000Z',
      },
    ];

    const overload = computeOverloadSummary(tasks, 4);
    expect(overload.isOverloaded).toBe(true);
    expect(overload.suggestedMoves[0]?.id).toBe('a2');

    const est = computeEstimateAccuracy(tasks, [
      {
        id: 'tl-1',
        taskId: 'a1',
        userId: 'u1',
        startedAt: '2026-12-06T07:00:00.000Z',
        endedAt: '2026-12-06T09:00:00.000Z', // 120m actual vs 60m estimate = 2.0x
      },
    ]);
    expect(est?.averageRatio).toBe(2);
  });

  it('generates repeating instances idempotently across frequencies, DST, far timezones, year boundary, and gaps without backlog', () => {
    const baseRule = (overrides: Partial<TaskRepeat> = {}): TaskRepeat => ({
      id: '11111111-1111-4111-8111-111111111111',
      userId: 'u1',
      title: 'Review lecture notes',
      notes: '15 min recap',
      urgent: false,
      important: true,
      estimateMin: 20,
      timeOfDay: '09:00',
      frequency: 'daily',
      daysOfWeek: [],
      startDate: '2026-12-30',
      endDate: null,
      paused: false,
      timezone: 'UTC',
      goalId: null,
      createdAt: '2026-12-30T00:00:00.000Z',
      updatedAt: '2026-12-30T00:00:00.000Z',
      ...overrides,
    });

    // Weekdays vs weekend
    const weekdayRule = baseRule({ frequency: 'weekdays' });
    expect(isRepeatDueOnDate(weekdayRule, '2026-12-31', 4)).toBe(true); // Thu
    expect(isRepeatDueOnDate(weekdayRule, '2027-01-02', 6)).toBe(false); // Sat

    // Custom Mon/Wed/Fri + endDate + paused
    const customRule = baseRule({
      frequency: 'custom',
      daysOfWeek: [1, 3, 5],
      endDate: '2027-01-04',
    });
    expect(formatRepeatSummary('custom', [5, 1, 3])).toBe('Mon, Wed, Fri');
    expect(isRepeatDueOnDate(customRule, '2027-01-01', 5)).toBe(true); // Fri
    expect(isRepeatDueOnDate(customRule, '2027-01-02', 6)).toBe(false); // Sat
    expect(isRepeatDueOnDate(customRule, '2027-01-06', 3)).toBe(false); // Past endDate
    expect(isRepeatDueOnDate({ ...customRule, paused: true }, '2027-01-01', 5)).toBe(false);

    // Year boundary + idempotency (run twice -> 0 duplicates)
    const rule = baseRule();
    const nyeNow = new Date('2026-12-31T08:00:00.000Z');
    const firstGen = generateRepeatInstancesForDate({
      rules: [rule],
      existingTasks: [],
      userId: 'u1',
      now: nyeNow,
    });
    expect(firstGen).toHaveLength(1);
    expect(firstGen[0].occurrenceDate).toBe('2026-12-31');

    const secondGen = generateRepeatInstancesForDate({
      rules: [rule],
      existingTasks: firstGen,
      userId: 'u1',
      now: nyeNow,
    });
    expect(secondGen).toHaveLength(0);

    // Year rollover Jan 1
    const nydNow = new Date('2027-01-01T08:00:00.000Z');
    const nydGen = generateRepeatInstancesForDate({
      rules: [rule],
      existingTasks: firstGen,
      userId: 'u1',
      now: nydNow,
    });
    expect(nydGen).toHaveLength(1);
    expect(nydGen[0].occurrenceDate).toBe('2027-01-01');
    expect(nydGen[0].id).not.toBe(firstGen[0].id);

    // Away for 10 days: generates ONLY today's instance, zero missed-day backlog
    const tenDaysLater = new Date('2027-01-11T09:00:00.000Z');
    const afterGapGen = generateRepeatInstancesForDate({
      rules: [rule],
      existingTasks: [],
      userId: 'u1',
      now: tenDaysLater,
    });
    expect(afterGapGen).toHaveLength(1);
    expect(afterGapGen[0].occurrenceDate).toBe('2027-01-11');

    // Far timezone (Pacific/Auckland is UTC+13 on Dec 31 20:00 UTC -> Jan 1 09:00 NZDT)
    const nzParts = getDatePartsInTimezone(new Date('2026-12-31T20:00:00.000Z'), 'Pacific/Auckland');
    expect(nzParts.dateKey).toBe('2027-01-01');
    const nzRule = baseRule({ timezone: 'Pacific/Auckland', startDate: '2026-12-30' });
    const nzGen = generateRepeatInstancesForDate({
      rules: [nzRule],
      existingTasks: [],
      userId: 'u1',
      now: new Date('2026-12-31T20:00:00.000Z'),
    });
    expect(nzGen).toHaveLength(1);
    expect(nzGen[0].occurrenceDate).toBe('2027-01-01');

    // DST transitions in America/New_York (spring forward 2026-03-08 & fall back 2026-11-01)
    const dstRule = baseRule({
      startDate: '2026-03-01',
      timezone: 'America/New_York',
      timeOfDay: '09:00',
    });
    const springDay = generateRepeatInstancesForDate({
      rules: [dstRule],
      existingTasks: [],
      userId: 'u1',
      now: new Date('2026-03-08T14:00:00.000Z'),
    });
    const fallDay = generateRepeatInstancesForDate({
      rules: [dstRule],
      existingTasks: springDay,
      userId: 'u1',
      now: new Date('2026-11-01T15:00:00.000Z'),
    });
    expect(springDay[0].occurrenceDate).toBe('2026-03-08');
    expect(fallDay[0].occurrenceDate).toBe('2026-11-01');
  });

  it('closes unfinished repeating tasks quietly as skipped at midnight and excludes skipped from score and report', async () => {
    const { computeWeeklyReport } = await import('./rewindLogic');
    const todayNow = new Date('2026-12-10T08:00:00.000Z');
    const tasks: Task[] = [
      {
        id: 'rep-yesterday',
        userId: 'u1',
        title: 'Daily spaced repetition',
        notes: '',
        urgent: false,
        important: true,
        quadrant: 'Q2',
        dueAt: '2026-12-09T09:00:00.000Z',
        estimateMin: 20,
        status: 'todo',
        carriedCount: 0,
        completedAt: null,
        createdAt: '2026-12-09T00:00:00.000Z',
        repeatId: 'rule-1',
        occurrenceDate: '2026-12-09',
      },
      {
        id: 'normal-yesterday',
        userId: 'u1',
        title: 'Finish OS lab report',
        notes: '',
        urgent: false,
        important: true,
        quadrant: 'Q2',
        dueAt: '2026-12-09T18:00:00.000Z',
        estimateMin: 45,
        status: 'todo',
        carriedCount: 0,
        completedAt: null,
        createdAt: '2026-12-09T00:00:00.000Z',
      },
      {
        id: 'rep-today-done',
        userId: 'u1',
        title: 'Daily spaced repetition',
        notes: '',
        urgent: false,
        important: true,
        quadrant: 'Q2',
        dueAt: '2026-12-10T09:00:00.000Z',
        estimateMin: 20,
        status: 'done',
        carriedCount: 0,
        completedAt: '2026-12-10T09:30:00.000Z',
        createdAt: '2026-12-10T00:00:00.000Z',
        repeatId: 'rule-1',
        occurrenceDate: '2026-12-10',
      },
    ];

    const afterCarry = applyMidnightCarryOver(tasks, todayNow, 'UTC');
    const repYest = afterCarry.find((t) => t.id === 'rep-yesterday');
    const normYest = afterCarry.find((t) => t.id === 'normal-yesterday');
    expect(repYest?.status).toBe('skipped');
    expect(repYest?.carriedCount).toBe(0);
    expect(normYest?.status).toBe('carried');
    expect(normYest?.carriedCount).toBe(1);

    // Excluded from daily score and weekly report completion percentage
    const scoreWithSkipped = calculateDailyScore({
      tasks: [repYest!, afterCarry[2]],
      habits: [],
      habitLogs: [],
      reviews: [],
      dateKey: '2026-12-10',
    });
    const scoreWithoutSkipped = calculateDailyScore({
      tasks: [afterCarry[2]],
      habits: [],
      habitLogs: [],
      reviews: [],
      dateKey: '2026-12-10',
    });
    expect(scoreWithSkipped.score).toBe(scoreWithoutSkipped.score);

    const report = computeWeeklyReport({
      tasks: [repYest!, afterCarry[2]],
      habits: [],
      habitLogs: [],
      reviews: [],
      timeLogs: [],
      now: todayNow,
    });
    expect(report.completionRate).toBe(100);
  });

  it('parses syllabus topic lines, computes unit/subject progress, and calculates exam pace', () => {
    const parsed = parseSyllabusTopicLines(`
      - Binary Search Trees
      1. AVL Rotations
      * Graph Traversal
      • Dynamic Programming

    `);
    expect(parsed).toEqual([
      'Binary Search Trees',
      'AVL Rotations',
      'Graph Traversal',
      'Dynamic Programming',
    ]);

    const progress = computeSyllabusProgress([
      { status: 'done' },
      { status: 'learning' },
      { status: 'revise' },
      { status: 'not_started' },
    ]);
    expect(progress).toEqual({
      total: 4,
      done: 1,
      learning: 1,
      revise: 1,
      notStarted: 1,
      percent: 25,
    });

    const pace = computeExamPace('2026-12-24', 6, '2026-12-14');
    expect(pace).toEqual({ status: 'upcoming', daysLeft: 10, topicsPerDay: 0.6 });

    const paceToday = computeExamPace('2026-12-14', 3, '2026-12-14');
    expect(paceToday).toEqual({ status: 'today', daysLeft: 0, topicsPerDay: 3 });

    const paceNoDate = computeExamPace(null, 5, '2026-12-14');
    expect(paceNoDate.status).toBe('no_date');
  });
});
