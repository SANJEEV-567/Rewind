import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { createBaseApp } from './app';

describe('REWIND API Multi-User Isolation, Validation & Cron Auth', () => {
  let server: Server;
  let baseUrl: string;
  let tokenA = '';
  let tokenB = '';
  let userBTaskId = '';
  let userBHabitId = '';

  const originalSupabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeAll(async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.CRON_SECRET = 'test-cron-secret-value';
    const app = createBaseApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Sign up User A and User B via email + password
    const resA = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'usera@university.edu',
        password: 'Password123!',
        name: 'User A',
      }),
    });
    const dataA = (await resA.json()) as { token: string };
    tokenA = dataA.token;

    const resB = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'userb@university.edu',
        password: 'Password456!',
        name: 'User B',
      }),
    });
    const dataB = (await resB.json()) as { token: string };
    tokenB = dataB.token;

    // Create a distinct private task & habit for User B
    const createTaskB = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        title: 'User B Private Thesis Draft',
        notes: 'Confidential notes',
        urgent: false,
        important: true,
        dueAt: null,
        estimateMin: 45,
      }),
    });
    const createdTaskJson = (await createTaskB.json()) as { task: { id: string } };
    userBTaskId = createdTaskJson.task.id;

    const createHabitB = await fetch(`${baseUrl}/api/habits`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ name: 'User B Private Habit', targetPerDay: 1 }),
    });
    const createdHabitJson = (await createHabitB.json()) as { habit: { id: string } };
    userBHabitId = createdHabitJson.habit.id;
  });

  const originalGeminiKey = process.env.GEMINI_API_KEY;

  afterAll(async () => {
    if (originalSupabaseServiceRoleKey !== undefined) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalSupabaseServiceRoleKey;
    } else {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
    if (originalGeminiKey !== undefined) {
      process.env.GEMINI_API_KEY = originalGeminiKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('enforces email + password authentication (valid login, wrong password 401, duplicate signup 409, short password 400)', async () => {
    const shortRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'short@university.edu', password: '123' }),
    });
    expect(shortRes.status).toBe(400);

    const dupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'userb@university.edu', password: 'Password456!' }),
    });
    expect(dupRes.status).toBe(409);

    const wrongPwdRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'userb@university.edu', password: 'WrongPassword!' }),
    });
    expect(wrongPwdRes.status).toBe(401);

    const validLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'userb@university.edu', password: 'Password456!' }),
    });
    expect(validLoginRes.status).toBe(200);
    const loginJson = (await validLoginRes.json()) as { token: string };
    expect(loginJson.token).toBeTruthy();
  });

  it('rejects unauthenticated requests to protected routes with 401', async () => {
    const wsRes = await fetch(`${baseUrl}/api/workspace`);
    expect(wsRes.status).toBe(401);

    const tasksRes = await fetch(`${baseUrl}/api/tasks`);
    expect(tasksRes.status).toBe(401);

    const exportRes = await fetch(`${baseUrl}/api/export`);
    expect(exportRes.status).toBe(401);

    const feedbackRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'bug', message: 'Unauth test message' }),
    });
    expect(feedbackRes.status).toBe(401);

    const adminRes = await fetch(`${baseUrl}/api/admin/summary`);
    expect(adminRes.status).toBe(401);
  });

  it('prevents User A from reading User B tasks or habits', async () => {
    const listARes = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(listARes.status).toBe(200);
    const listA = (await listARes.json()) as { tasks: { id: string; title: string }[] };
    expect(listA.tasks.some((t) => t.id === userBTaskId)).toBe(false);

    const wsARes = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const wsA = (await wsARes.json()) as {
      tasks: { id: string }[];
      habits: { id: string }[];
    };
    expect(wsA.tasks.some((t) => t.id === userBTaskId)).toBe(false);
    expect(wsA.habits.some((h) => h.id === userBHabitId)).toBe(false);
  });

  it('prevents User A from modifying, moving, timing, or deleting User B tasks and habits', async () => {
    const patchRes = await fetch(`${baseUrl}/api/tasks/${userBTaskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ title: 'Tampered by User A', status: 'done' }),
    });
    expect(patchRes.status).toBe(404);

    const moveRes = await fetch(`${baseUrl}/api/tasks/${userBTaskId}/move`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ quadrant: 'Q4' }),
    });
    expect(moveRes.status).toBe(404);

    const timeRes = await fetch(`${baseUrl}/api/time-logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        taskId: userBTaskId,
        startedAt: new Date(Date.now() - 60_000).toISOString(),
        endedAt: new Date().toISOString(),
      }),
    });
    expect(timeRes.status).toBe(404);

    const delRes = await fetch(`${baseUrl}/api/tasks/${userBTaskId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(delRes.status).toBe(404);

    const habitLogRes = await fetch(`${baseUrl}/api/habits/${userBHabitId}/log`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ date: '2026-12-06', value: 1 }),
    });
    expect(habitLogRes.status).toBe(404);

    const habitPatchRes = await fetch(`${baseUrl}/api/habits/${userBHabitId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ name: 'Hijacked habit' }),
    });
    expect(habitPatchRes.status).toBe(404);

    const habitDelRes = await fetch(`${baseUrl}/api/habits/${userBHabitId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(habitDelRes.status).toBe(404);

    // Verify User B task is completely untouched
    const listBRes = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const listB = (await listBRes.json()) as {
      tasks: { id: string; title: string; quadrant: string; status: string }[];
    };
    const userBTask = listB.tasks.find((t) => t.id === userBTaskId);
    expect(userBTask).toBeDefined();
    expect(userBTask?.title).toBe('User B Private Thesis Draft');
    expect(userBTask?.quadrant).toBe('Q2');
    expect(userBTask?.status).toBe('todo');
  });

  it('rejects invalid Zod task payloads with HTTP 400', async () => {
    const badRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        title: '',
        urgent: true,
        important: true,
        estimateMin: 999,
      }),
    });
    expect(badRes.status).toBe(400);
  });

  it('protects /api/cron/carryover with CRON_SECRET', async () => {
    const unauthCron = await fetch(`${baseUrl}/api/cron/carryover`, {
      method: 'POST',
    });
    expect(unauthCron.status).toBe(401);

    const wrongCron = await fetch(`${baseUrl}/api/cron/carryover`, {
      method: 'POST',
      headers: { Authorization: 'Bearer wrong-secret' },
    });
    expect(wrongCron.status).toBe(401);

    const validCron = await fetch(`${baseUrl}/api/cron/carryover`, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-cron-secret-value' },
    });
    expect(validCron.status).toBe(200);
    const json = (await validCron.json()) as { ok: boolean };
    expect(json.ok).toBe(true);
  });

  it('enforces strict Zod validation on dates, time logs, and query filters', async () => {
    const badDueRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        title: 'Task with malformed date',
        urgent: false,
        important: true,
        dueAt: 'not-a-valid-date',
        estimateMin: 25,
      }),
    });
    expect(badDueRes.status).toBe(400);

    const badTimeLog = await fetch(`${baseUrl}/api/time-logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        taskId: userBTaskId,
        startedAt: '2026-12-06T12:00:00.000Z',
        endedAt: '2026-12-06T11:00:00.000Z',
      }),
    });
    expect(badTimeLog.status).toBe(400);

    const badTaskDateFilter = await fetch(`${baseUrl}/api/tasks?date=12-06-2026`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(badTaskDateFilter.status).toBe(400);

    const badExportFormat = await fetch(`${baseUrl}/api/export?format=xml`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(badExportFormat.status).toBe(400);
  });

  it('exports CSV and JSON strictly scoped to the authenticated user and neutralizes CSV formulas', async () => {
    // Create a task for User A with a formula-like title
    const createFormula = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        title: '=SUM(1+1)',
        notes: '',
        urgent: false,
        important: false,
        dueAt: null,
        estimateMin: 15,
      }),
    });
    expect(createFormula.status).toBe(201);

    const csvRes = await fetch(`${baseUrl}/api/export?format=csv`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain(`"'=SUM(1+1)"`);
    expect(csvText).not.toContain('User B Private Thesis Draft');

    const jsonRes = await fetch(`${baseUrl}/api/export?format=json`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(jsonRes.status).toBe(200);
    const jsonData = (await jsonRes.json()) as { tasks: { title: string }[] };
    expect(jsonData.tasks.some((t) => t.title === 'User B Private Thesis Draft')).toBe(false);
  });

  it('carries unfinished past-due tasks when saving Night Review and validates feedback & admin summary', async () => {
    // Create a past-due task for User A
    const pastDueIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const pastTaskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        title: 'Past due lab report',
        notes: '',
        urgent: false,
        important: true,
        dueAt: pastDueIso,
        estimateMin: 30,
      }),
    });
    expect(pastTaskRes.status).toBe(201);

    const reviewRes = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        date: new Date().toISOString().slice(0, 10),
        mood: 4,
        wentWell: 'Protected Q2 study block',
        didnt: 'Late evening distraction',
        fix: 'Start with Q2 before messages',
      }),
    });
    expect(reviewRes.status).toBe(200);
    const reviewPayload = (await reviewRes.json()) as {
      review: { id: string };
      tasks: { title: string; status: string; carriedCount: number }[];
    };
    const carriedTask = reviewPayload.tasks.find((t) => t.title === 'Past due lab report');
    expect(carriedTask?.status).toBe('carried');
    expect(carriedTask?.carriedCount).toBeGreaterThanOrEqual(1);

    // Feedback validation & submission
    const badFeedback = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ category: 'bug', message: 'hi', page: '/today', viewport: '1280x800' }),
    });
    expect(badFeedback.status).toBe(400);

    const goodFeedback = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        category: 'feedback',
        message: 'Night review carry-over worked smoothly on tablet.',
        page: '/review',
        viewport: '820x1180',
      }),
    });
    expect(goodFeedback.status).toBe(201);
    const fbJson = (await goodFeedback.json()) as { ok: boolean; id: string; delivered: boolean };
    expect(fbJson.ok).toBe(true);
    expect(typeof fbJson.delivered).toBe('boolean');

    // Reminders toggle (pushEnabled) persists cleanly in settings
    const pushRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ pushEnabled: true }),
    });
    expect(pushRes.status).toBe(200);
    const pushJson = (await pushRes.json()) as { profile: { pushEnabled: boolean } };
    expect(pushJson.profile.pushEnabled).toBe(true);

    // Admin summary returns aggregate counts without leaking private task titles
    const summaryRes = await fetch(`${baseUrl}/api/admin/summary`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(summaryRes.status).toBe(200);
    const summaryText = await summaryRes.text();
    const summary = JSON.parse(summaryText) as {
      totalUsers: number;
      activeToday: number;
      aiCallsToday: number;
      feedbackCount: number;
    };
    expect(summary.totalUsers).toBeGreaterThanOrEqual(2);
    expect(summary.feedbackCount).toBeGreaterThanOrEqual(1);
    expect(summaryText).not.toContain('User B Private Thesis Draft');
  });

  it('starts every new account completely empty and isolates import-local migration per user with deduplication', async () => {
    // New User C signs up -> workspace must start with 0 tasks, 0 habits, 0 reviews, 0 goals, score 0
    const resC = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'userc-empty@university.edu',
        password: 'Password789!',
        name: 'User C',
      }),
    });
    expect(resC.status).toBe(201);
    const { token: tokenC } = (await resC.json()) as { token: string };

    const wsRes = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Authorization: `Bearer ${tokenC}` },
    });
    expect(wsRes.status).toBe(200);
    const emptyWs = (await wsRes.json()) as {
      tasks: unknown[];
      habits: unknown[];
      reviews: unknown[];
      goals: unknown[];
      dailyScore: { score: number };
    };
    expect(emptyWs.tasks).toHaveLength(0);
    expect(emptyWs.habits).toHaveLength(0);
    expect(emptyWs.reviews).toHaveLength(0);
    expect(emptyWs.goals).toHaveLength(0);
    expect(emptyWs.dailyScore.score).toBe(0);

    // One-time local migration imports strictly into User C and deduplicates repeated calls
    const localPayload = {
      tasks: [
        { title: 'Migrated Study Task', notes: '', urgent: false, important: true, dueAt: null, estimateMin: 30 },
      ],
      habits: [{ name: 'Migrated Stretch', targetPerDay: 1 }],
      pomodoroSettings: { pomodoroFocusMin: 40 },
    };
    const imp1 = await fetch(`${baseUrl}/api/workspace/import-local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenC}` },
      body: JSON.stringify(localPayload),
    });
    expect(imp1.status).toBe(200);
    const imp2 = await fetch(`${baseUrl}/api/workspace/import-local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenC}` },
      body: JSON.stringify(localPayload),
    });
    expect(imp2.status).toBe(200);
    const afterDupImport = (await imp2.json()) as {
      tasks: { title: string }[];
      habits: { name: string }[];
      profile: { pomodoroFocusMin: number };
    };
    expect(afterDupImport.tasks).toHaveLength(1);
    expect(afterDupImport.habits).toHaveLength(1);
    expect(afterDupImport.profile.pomodoroFocusMin).toBe(40);

    // Verify User B remains completely unaffected
    const listBRes = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const listB = (await listBRes.json()) as { tasks: { id: string; title: string }[] };
    expect(listB.tasks.some((t) => t.id === userBTaskId)).toBe(true);
    expect(listB.tasks.some((t) => t.title === 'Migrated Study Task')).toBe(false);
  });

  it('enforces per-user daily AI rate limits on backend AI routes', async () => {
    delete process.env.GEMINI_API_KEY;

    for (let i = 0; i < 30; i += 1) {
      const res = await fetch(`${baseUrl}/api/ai/parse-tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({ input: `unique student task item ${i}` }),
      });
      // Without GEMINI_API_KEY configured in test env, server returns 503 after recording the quota call
      expect(res.status).toBe(503);
    }

    // 31st distinct call for User A hits daily rate limit (429)
    const limitedRes = await fetch(`${baseUrl}/api/ai/parse-tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ input: 'unique student task item 31' }),
    });
    expect(limitedRes.status).toBe(429);

    // User B maintains an independent daily AI quota
    const userBRes = await fetch(`${baseUrl}/api/ai/parse-tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ input: 'user b task prompt' }),
    });
    expect(userBRes.status).toBe(503);
  });

  it('deletes User A account without impacting User B data', async () => {
    const goalRes = await fetch(`${baseUrl}/api/goals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ title: 'Build portfolio', category: 'projects', weeklyTargetHours: 4 }),
    });
    expect(goalRes.status).toBe(201);

    const sleepRes = await fetch(`${baseUrl}/api/sleep-logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ date: '2026-12-06', bedtime: '22:45', hours: 7.5 }),
    });
    expect(sleepRes.status).toBe(200);

    const delARes = await fetch(`${baseUrl}/api/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(delARes.status).toBe(200);

    const listBRes = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(listBRes.status).toBe(200);
    const listB = (await listBRes.json()) as { tasks: { id: string }[] };
    expect(listB.tasks.some((t) => t.id === userBTaskId)).toBe(true);
  });

  it('supports HttpOnly session cookies, neutral forgot-password, change-password session revocation, and delete confirmation', async () => {
    const testEmail = 'cookie-test@university.edu';
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: 'InitialPassword123',
        confirmPassword: 'InitialPassword123',
        name: 'Cookie User',
      }),
    });
    expect(signupRes.status).toBe(201);
    const setCookieHeader = signupRes.headers.get('set-cookie') || '';
    expect(setCookieHeader).toContain('rewind_session=');
    expect(setCookieHeader).toContain('HttpOnly');
    const cookiePair = setCookieHeader.split(';')[0];

    // /api/auth/me succeeds with HttpOnly cookie only
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    expect(meRes.status).toBe(200);

    // Forgot password always returns neutral 200 for known and unknown emails
    for (const candidate of [testEmail, 'nonexistent@university.edu']) {
      const fpRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: candidate }),
      });
      expect(fpRes.status).toBe(200);
      const fpJson = (await fpRes.json()) as { message: string };
      expect(fpJson.message).toBe('If that email exists, we sent a reset link.');
    }

    // Change password invalidates prior session cookie & returns new token
    const cpRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({
        currentPassword: 'InitialPassword123',
        newPassword: 'UpdatedLongPassphrase2026',
        confirmPassword: 'UpdatedLongPassphrase2026',
      }),
    });
    expect(cpRes.status).toBe(200);
    const cpJson = (await cpRes.json()) as { token: string };

    // Old session cookie is now revoked
    const oldSessionRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    expect(oldSessionRes.status).toBe(401);

    // Wrong confirmation on account delete returns 400; valid email confirmation deletes account
    const badDelRes = await fetch(`${baseUrl}/api/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cpJson.token}` },
      body: JSON.stringify({ confirmation: 'wrong-confirmation' }),
    });
    expect(badDelRes.status).toBe(400);

    const goodDelRes = await fetch(`${baseUrl}/api/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cpJson.token}` },
      body: JSON.stringify({ confirmation: testEmail }),
    });
    expect(goodDelRes.status).toBe(200);
  });

  it('enforces signup honeypot, 5/hr per-IP signup-guard rate limiting, login-guard, and config-warning log', async () => {
    const honeypotRes = await fetch(`${baseUrl}/api/auth/signup-guard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
      body: JSON.stringify({
        email: 'bot@university.edu',
        website: 'https://spam.example.com',
      }),
    });
    expect(honeypotRes.status).toBe(400);

    for (let i = 0; i < 5; i += 1) {
      const okRes = await fetch(`${baseUrl}/api/auth/signup-guard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.11' },
        body: JSON.stringify({ email: `student-${i}@university.edu` }),
      });
      expect(okRes.status).toBe(200);
    }

    const limitedRes = await fetch(`${baseUrl}/api/auth/signup-guard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.11' },
      body: JSON.stringify({ email: 'student-6@university.edu' }),
    });
    expect(limitedRes.status).toBe(429);

    const loginGuardRes = await fetch(`${baseUrl}/api/auth/login-guard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.12' },
      body: JSON.stringify({ email: 'student-login@university.edu' }),
    });
    expect(loginGuardRes.status).toBe(200);

    const warnRes = await fetch(`${baseUrl}/api/auth/config-warning`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'signup_missing_session' }),
    });
    expect(warnRes.status).toBe(200);
  });

  it('validates and persists per-user Pomodoro timer settings within Zod bounds', async () => {
    const invalidRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ pomodoroFocusMin: 2 }),
    });
    expect(invalidRes.status).toBe(400);

    const validRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        pomodoroFocusMin: 50,
        pomodoroShortBreakMin: 10,
        pomodoroLongBreakMin: 20,
        pomodoroSessionsBeforeLong: 3,
        pomodoroAutoStartBreaks: true,
      }),
    });
    expect(validRes.status).toBe(200);
    const json = (await validRes.json()) as {
      profile: {
        pomodoroFocusMin: number;
        pomodoroShortBreakMin: number;
        pomodoroLongBreakMin: number;
        pomodoroSessionsBeforeLong: number;
        pomodoroAutoStartBreaks: boolean;
      };
    };
    expect(json.profile.pomodoroFocusMin).toBe(50);
    expect(json.profile.pomodoroShortBreakMin).toBe(10);
    expect(json.profile.pomodoroLongBreakMin).toBe(20);
    expect(json.profile.pomodoroSessionsBeforeLong).toBe(3);
    expect(json.profile.pomodoroAutoStartBreaks).toBe(true);
  });

  it('supports repeating task creation, idempotent rollover, edit/delete scopes, stale conflict, completed protection, and cross-user isolation', async () => {
    await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ timezone: 'UTC' }),
    });
    const todayDate = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86_400_000);
    const tomorrowIso = tomorrow.toISOString();

    // 1. User B creates a daily repeating task
    const createRepRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        title: 'Daily Algorithms Drill',
        notes: '30m warm up',
        urgent: false,
        important: true,
        dueAt: null,
        estimateMin: 30,
        repeat: {
          frequency: 'daily',
          daysOfWeek: [],
          startDate: todayDate,
          endDate: null,
          timezone: 'UTC',
        },
      }),
    });
    expect(createRepRes.status).toBe(201);
    const createdRep = (await createRepRes.json()) as {
      task: { id: string; title: string; repeatId: string | null; updatedAt?: string };
      taskRepeat: { id: string; frequency: string; paused: boolean } | null;
    };
    expect(createdRep.task.repeatId).toBeTruthy();
    expect(createdRep.taskRepeat?.frequency).toBe('daily');
    const repeatId = createdRep.taskRepeat!.id;
    const todayTaskId = createdRep.task.id;

    // 2. Cross-user isolation: User A cannot edit/delete User B's repeat rule or repeating task
    const crossPatchRepeat = await fetch(`${baseUrl}/api/task-repeats/${repeatId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ paused: true }),
    });
    expect(crossPatchRepeat.status).toBe(404);

    const crossDelRepeat = await fetch(`${baseUrl}/api/task-repeats/${repeatId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(crossDelRepeat.status).toBe(404);

    const crossPatchTask = await fetch(`${baseUrl}/api/tasks/${todayTaskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ title: 'Tampered by A', scope: 'all' }),
    });
    expect(crossPatchTask.status).toBe(404);

    // 3. Stale edit check returns 409 STALE_EDIT
    const staleRes = await fetch(`${baseUrl}/api/tasks/${todayTaskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        title: 'Stale write',
        expectedUpdatedAt: '2000-01-01T00:00:00.000Z',
        scope: 'one',
      }),
    });
    expect(staleRes.status).toBe(409);

    // 4. Complete today's instance, then edit its title/notes (completedAt & status must stay preserved)
    const doneRes = await fetch(`${baseUrl}/api/tasks/${todayTaskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ status: 'done' }),
    });
    expect(doneRes.status).toBe(200);
    const doneTask = ((await doneRes.json()) as { task: { completedAt: string | null } }).task;
    expect(doneTask.completedAt).toBeTruthy();

    const editDoneRes = await fetch(`${baseUrl}/api/tasks/${todayTaskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        title: 'Completed Drill Renamed',
        notes: 'Solved two mediums',
        urgent: true,
        scope: 'one',
      }),
    });
    expect(editDoneRes.status).toBe(200);
    const editedDone = ((await editDoneRes.json()) as {
      task: { title: string; status: string; completedAt: string | null; urgent: boolean };
    }).task;
    expect(editedDone.title).toBe('Completed Drill Renamed');
    expect(editedDone.status).toBe('done');
    expect(editedDone.completedAt).toBe(doneTask.completedAt);

    // 5. Simulate tomorrow rollover via cron twice (idempotent: only 1 instance for tomorrow)
    for (let i = 0; i < 2; i++) {
      const cronRes = await fetch(`${baseUrl}/api/cron/carryover`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-cron-secret-value',
        },
        body: JSON.stringify({ nowIso: tomorrowIso }),
      });
      expect(cronRes.status).toBe(200);
    }

    const wsRes = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const ws = (await wsRes.json()) as {
      tasks: { id: string; title: string; status: string; repeatId: string | null; occurrenceDate: string | null }[];
      taskRepeats: { id: string; paused: boolean }[];
    };
    const tomorrowInstances = ws.tasks.filter(
      (t) => t.repeatId === repeatId && t.occurrenceDate === tomorrowIso.slice(0, 10)
    );
    expect(tomorrowInstances).toHaveLength(1);
    const tomorrowTask = tomorrowInstances[0];

    // 6. Edit "future" updates tomorrow's active instance while completed history keeps its title
    const futureEditRes = await fetch(`${baseUrl}/api/tasks/${tomorrowTask.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        title: 'Daily Algorithms Drill v2',
        scope: 'future',
      }),
    });
    expect(futureEditRes.status).toBe(200);

    const wsAfterFutureRes = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const wsAfterFuture = (await wsAfterFutureRes.json()) as {
      tasks: { id: string; title: string; status: string; repeatId: string | null }[];
      taskRepeats: { id: string; endDate: string | null; title: string }[];
    };
    expect(wsAfterFuture.tasks.find((t) => t.id === todayTaskId)?.title).toBe(
      'Completed Drill Renamed'
    );
    const updatedTomorrow = wsAfterFuture.tasks.find((t) => t.id === tomorrowTask.id);
    expect(updatedTomorrow?.title).toBe('Daily Algorithms Drill v2');
    const newRepeatId = updatedTomorrow?.repeatId;
    expect(newRepeatId).toBeTruthy();
    expect(newRepeatId).not.toBe(repeatId);
    expect(wsAfterFuture.taskRepeats.find((r) => r.id === repeatId)?.endDate).toBe(todayDate);

    // 7. Delete with scope=all deletes tomorrow's rule + active instances, keeping completed history
    const delAllRes = await fetch(`${baseUrl}/api/tasks/${tomorrowTask.id}?scope=all`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(delAllRes.status).toBe(200);

    const wsFinalRes = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const wsFinal = (await wsFinalRes.json()) as {
      tasks: { id: string }[];
      taskRepeats: { id: string }[];
    };
    expect(wsFinal.tasks.some((t) => t.id === todayTaskId)).toBe(true);
    expect(wsFinal.tasks.some((t) => t.id === tomorrowTask.id)).toBe(false);
    expect(wsFinal.taskRepeats.some((r) => r.id === newRepeatId)).toBe(false);
  });

  it('enforces per-user isolation on personal syllabus subjects, units, and topics', async () => {
    const subRes = await fetch(`${baseUrl}/api/syllabus/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Operating Systems', examDate: '2026-12-30' }),
    });
    expect(subRes.status).toBe(201);
    const { subject } = (await subRes.json()) as { subject: { id: string } };

    const unitRes = await fetch(`${baseUrl}/api/syllabus/units`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        subjectId: subject.id,
        title: 'Unit 1: Processes',
        topics: ['Scheduling', 'Deadlocks'],
      }),
    });
    expect(unitRes.status).toBe(201);
    const { topics } = (await unitRes.json()) as { topics: { id: string; status: string }[] };
    expect(topics).toHaveLength(2);

    // User B cannot view, update, or delete User A's syllabus
    const sylBRes = await fetch(`${baseUrl}/api/syllabus`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const sylB = (await sylBRes.json()) as { subjects: { id: string }[] };
    expect(sylB.subjects.some((s) => s.id === subject.id)).toBe(false);

    const crossPatch = await fetch(`${baseUrl}/api/syllabus/topics/${topics[0].id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ status: 'done' }),
    });
    expect(crossPatch.status).toBe(404);

    // User A updates topic status
    const okPatch = await fetch(`${baseUrl}/api/syllabus/topics/${topics[0].id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ status: 'done' }),
    });
    expect(okPatch.status).toBe(200);
    const updated = (await okPatch.json()) as { topic: { status: string } };
    expect(updated.topic.status).toBe('done');
  });

  it('allows two users to share a group via invite code while blocking non-members', async () => {
    const createRes = await fetch(`${baseUrl}/api/groups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ name: 'OS Study Group' }),
    });
    expect(createRes.status).toBe(201);
    const { group } = (await createRes.json()) as {
      group: { id: string; inviteCode: string; myRole: string };
    };
    expect(group.myRole).toBe('owner');
    expect(group.inviteCode.length).toBeGreaterThanOrEqual(6);

    // Before joining, User B cannot see the group
    const listBeforeB = await fetch(`${baseUrl}/api/groups`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const beforeData = (await listBeforeB.json()) as { groups: { id: string }[] };
    expect(beforeData.groups.some((g) => g.id === group.id)).toBe(false);

    // Invalid code rejected with 404
    const badJoin = await fetch(`${baseUrl}/api/groups/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ inviteCode: 'WRONGCODE' }),
    });
    expect(badJoin.status).toBe(404);

    // User B joins via invite code
    const joinRes = await fetch(`${baseUrl}/api/groups/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ inviteCode: group.inviteCode }),
    });
    expect(joinRes.status).toBe(200);
    const joined = (await joinRes.json()) as {
      group: { id: string; myRole: string; members: { role: string }[] };
    };
    expect(joined.group.id).toBe(group.id);
    expect(joined.group.myRole).toBe('member');
    expect(joined.group.members).toHaveLength(2);

    // Member cannot edit or delete owner's group
    const memberPatch = await fetch(`${baseUrl}/api/groups/${group.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ name: 'Hijacked Name' }),
    });
    expect(memberPatch.status).toBe(403);

    // Stage 3: Shared syllabus created by User A is visible to User B, with independent per-user progress
    const subRes = await fetch(`${baseUrl}/api/groups/${group.id}/syllabus/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Operating Systems' }),
    });
    expect(subRes.status).toBe(201);
    const { subject } = (await subRes.json()) as { subject: { id: string } };

    const unitRes = await fetch(`${baseUrl}/api/groups/${group.id}/syllabus/units`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        subjectId: subject.id,
        title: 'Unit 1',
        topics: ['Processes', 'Threads'],
      }),
    });
    expect(unitRes.status).toBe(201);
    const { topics } = (await unitRes.json()) as { topics: { id: string }[] };

    // User A marks Processes as done; User B marks Processes as learning
    await fetch(`${baseUrl}/api/groups/${group.id}/syllabus/topics/${topics[0].id}/progress`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ status: 'done' }),
    });
    await fetch(`${baseUrl}/api/groups/${group.id}/syllabus/topics/${topics[0].id}/progress`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ status: 'learning' }),
    });

    const wsBRes = await fetch(`${baseUrl}/api/groups/${group.id}/workspace`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(wsBRes.status).toBe(200);
    const wsB = (await wsBRes.json()) as {
      topics: { id: string }[];
      progress: { userId: string; status: string }[];
    };
    expect(wsB.topics).toHaveLength(2);
    expect(wsB.progress).toHaveLength(2);
    expect(wsB.progress.some((p) => p.status === 'done')).toBe(true);
    expect(wsB.progress.some((p) => p.status === 'learning')).toBe(true);

    // Stage 4: Group tasks, notes/links, synced focus timer, "I'm stuck" help thread, activity & non-member rejection
    const gTaskRes = await fetch(`${baseUrl}/api/groups/${group.id}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Review Chapter 4 exercises' }),
    });
    expect(gTaskRes.status).toBe(201);

    const gNoteRes = await fetch(`${baseUrl}/api/groups/${group.id}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        title: 'OS Cheat Sheet',
        body: 'Great deadlock summary.',
        linkUrl: 'https://example.com/os-notes',
      }),
    });
    expect(gNoteRes.status).toBe(201);

    const badNoteRes = await fetch(`${baseUrl}/api/groups/${group.id}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        title: 'XSS Link',
        body: '',
        linkUrl: 'javascript:alert(1)',
      }),
    });
    expect(badNoteRes.status).toBe(400);

    const timerStartRes = await fetch(`${baseUrl}/api/groups/${group.id}/timer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ action: 'start', phase: 'focus', durationSec: 1500 }),
    });
    expect(timerStartRes.status).toBe(200);
    const { timer } = (await timerStartRes.json()) as {
      timer: { status: string; endAt: string | null };
    };
    expect(timer.status).toBe('running');
    expect(timer.endAt).toBeTruthy();

    const helpRes = await fetch(`${baseUrl}/api/groups/${group.id}/help`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ topicId: topics[1].id, note: 'Confused about user vs kernel threads' }),
    });
    expect(helpRes.status).toBe(201);
    const { help } = (await helpRes.json()) as { help: { id: string } };

    const replyRes = await fetch(`${baseUrl}/api/groups/${group.id}/help/${help.id}/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ message: 'User threads switch faster without kernel syscalls.' }),
    });
    expect(replyRes.status).toBe(201);

    const wsAfterCollabRes = await fetch(`${baseUrl}/api/groups/${group.id}/workspace`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const wsAfterCollab = (await wsAfterCollabRes.json()) as {
      tasks: { title: string }[];
      notes: { title: string }[];
      timer: { status: string };
      helpRequests: { replies: { message: string }[] }[];
      activity: { summary: string }[];
    };
    expect(wsAfterCollab.tasks.some((t) => t.title === 'Review Chapter 4 exercises')).toBe(true);
    expect(wsAfterCollab.notes.some((n) => n.title === 'OS Cheat Sheet')).toBe(true);
    expect(wsAfterCollab.timer.status).toBe('running');
    expect(wsAfterCollab.helpRequests[0]?.replies).toHaveLength(1);
    expect(wsAfterCollab.activity.length).toBeGreaterThanOrEqual(4);

    // Non-member account C cannot access group workspace, tasks, notes, timer, or help
    const signupC = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Outsider',
        email: `outsider-${Date.now()}@university.edu`,
        password: 'outsider secret pass 2026',
      }),
    });
    const dataC = (await signupC.json()) as { token: string };
    const tokenC = dataC.token;

    const outsiderWs = await fetch(`${baseUrl}/api/groups/${group.id}/workspace`, {
      headers: { Authorization: `Bearer ${tokenC}` },
    });
    expect(outsiderWs.status).toBe(404);

    const outsiderTask = await fetch(`${baseUrl}/api/groups/${group.id}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenC}` },
      body: JSON.stringify({ title: 'Sneak in' }),
    });
    expect(outsiderTask.status).toBe(404);

    // Non-owner member B cannot mutate shared syllabus or remove members
    const memberAddSub = await fetch(`${baseUrl}/api/groups/${group.id}/syllabus/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ title: 'Unauthorized Subject' }),
    });
    expect(memberAddSub.status).toBe(403);

    // Member A ("I can help") volunteers to teach topic, and both A & B mark topic Revise
    const helperRes = await fetch(`${baseUrl}/api/groups/${group.id}/syllabus/topics/${topics[1].id}/helper`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ canHelp: true, note: 'Happy to walk through threads' }),
    });
    expect(helperRes.status).toBe(200);

    // Owner A can remove Member B; afterward Member B loses access cleanly
    const wsMetaRes = await fetch(`${baseUrl}/api/groups/${group.id}/workspace`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const wsMeta = (await wsMetaRes.json()) as {
      group: { members: { userId: string; role: string }[] };
      topicHelpers: { topicId: string; userId: string }[];
    };
    expect(wsMeta.topicHelpers.some((h) => h.topicId === topics[1].id)).toBe(true);
    const memberB = wsMeta.group.members.find((m) => m.role === 'member');
    expect(memberB).toBeTruthy();

    const memberTryRemove = await fetch(`${baseUrl}/api/groups/${group.id}/members/${memberB!.userId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(memberTryRemove.status).toBe(403);

    const ownerRemoveB = await fetch(`${baseUrl}/api/groups/${group.id}/members/${memberB!.userId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(ownerRemoveB.status).toBe(200);

    const bAfterRemove = await fetch(`${baseUrl}/api/groups/${group.id}/workspace`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(bAfterRemove.status).toBe(404);
  });

  it('refuses in-memory fallback with 503 when REWIND_REQUIRE_SUPABASE is enabled without Supabase env', async () => {
    const prev = process.env.REWIND_REQUIRE_SUPABASE;
    process.env.REWIND_REQUIRE_SUPABASE = 'true';
    try {
      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'any@university.edu', password: 'password1234' }),
      });
      expect(loginRes.status).toBe(503);

      const wsRes = await fetch(`${baseUrl}/api/workspace`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      expect(wsRes.status).toBe(503);
    } finally {
      if (prev === undefined) delete process.env.REWIND_REQUIRE_SUPABASE;
      else process.env.REWIND_REQUIRE_SUPABASE = prev;
    }
  });
});
