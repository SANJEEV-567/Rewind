import express, { NextFunction, Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  authenticateRequest,
  AuthSessionUser,
  buildSessionCookie,
  clearSessionCookie,
  createUserSupabaseClient,
  getSupabaseServiceClient,
  hashPassword,
  signSessionToken,
  verifyCronSecret,
  verifyPassword,
  verifyTurnstileToken,
} from './auth.js';
import { rewindRepo } from './repository.js';
import {
  bulkCarryOverSupabaseUser,
  createSupabaseGoal,
  createSupabaseHabit,
  createSupabaseTask,
  deleteSupabaseGoal,
  deleteSupabaseHabit,
  deleteSupabaseTask,
  deleteSupabaseTaskRepeat,
  exportSupabaseUserData,
  getSupabaseWorkspace,
  importLocalToSupabaseWorkspace,
  listSupabaseTasks,
  logSupabaseHabit,
  logSupabaseTimeSession,
  moveSupabaseTaskQuadrant,
  saveSupabaseWeeklyInsight,
  submitSupabaseFeedback,
  updateSupabaseSettings,
  updateSupabaseTask,
  updateSupabaseTaskRepeat,
  upsertSupabaseReview,
  upsertSupabaseSleepLog,
} from './supabaseStore.js';
import { tasksToCsv } from '../src/lib/rewindLogic.js';
import { TaskScopeSchema } from '../src/types/rewind.js';
import {
  AuthForgotPasswordSchema,
  AuthPasswordLoginSchema,
  AuthPasswordSignupSchema,
  AuthResendSchema,
  ChangeEmailSchema,
  ChangePasswordSchema,
  CreateGoalInputSchema,
  CreateHabitInputSchema,
  CreateTaskInputSchema,
  ExportQuerySchema,
  FeedbackInputSchema,
  ImportLocalWorkspaceSchema,
  LogHabitInputSchema,
  MoveQuadrantInputSchema,
  ParsedAiTasksResponseSchema,
  ParseTasksBodySchema,
  SleepLogInputSchema,
  TaskQuerySchema,
  TimeLogInputSchema,
  UpdateRepeatRuleInputSchema,
  UpdateSettingsInputSchema,
  UpdateTaskInputSchema,
  UpsertReviewInputSchema,
  WeeklyInsightBodySchema,
} from '../src/lib/sharedSchemas.js';

export const DAILY_AI_LIMIT = 30;
const WRITE_PER_MIN_LIMIT = 60;

const aiRateLimitMap = new Map<string, { day: string; count: number }>();
const writeRateLimitMap = new Map<string, { minuteBucket: number; count: number }>();
const authIpLimitMap = new Map<string, { windowStart: number; count: number }>();
const authEmailLimitMap = new Map<string, { windowStart: number; count: number }>();
const parseCache = new Map<string, unknown[]>();
const insightCache = new Map<string, string>();

const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_IP_LIMIT = 60;
const AUTH_EMAIL_LIMIT = 10;

function isSecureRequest(req: Request): boolean {
  return req.secure || req.header('x-forwarded-proto') === 'https';
}

function getClientIp(req: Request): string {
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.ip || 'unknown';
}

function consumeAuthBucket(
  store: Map<string, { windowStart: number; count: number }>,
  key: string,
  limit: number
): boolean {
  const now = Date.now();
  const entry = store.get(key);
  if (!entry || now - entry.windowStart > AUTH_WINDOW_MS) {
    store.set(key, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= limit) {
    return false;
  }
  entry.count += 1;
  return true;
}

function checkAuthAttemptRateLimit(req: Request, email?: string): boolean {
  const ipOk = consumeAuthBucket(authIpLimitMap, getClientIp(req), AUTH_IP_LIMIT);
  if (!ipOk) return false;
  if (email) {
    return consumeAuthBucket(authEmailLimitMap, email.trim().toLowerCase(), AUTH_EMAIL_LIMIT);
  }
  return true;
}

async function delayAuthResponse(ms = 120): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

interface AuthedRequest extends Request {
  authUser?: AuthSessionUser;
}

function getSupabaseForUser(user: AuthSessionUser): SupabaseClient | null {
  if (user.provider !== 'supabase') return null;
  const userClient = createUserSupabaseClient(user.rawToken);
  if (!userClient) {
    throw new Error('User-scoped Supabase client unavailable; refusing service-role fallback.');
  }
  return userClient;
}

function rejectClientSuppliedUserId(req: Request, res: Response, next: NextFunction) {
  if (
    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) &&
    req.body &&
    typeof req.body === 'object' &&
    !Array.isArray(req.body)
  ) {
    const record = req.body as Record<string, unknown>;
    if ('userId' in record || 'user_id' in record) {
      res.status(403).json({ error: 'Client-supplied user_id is forbidden.' });
      return;
    }
  }
  next();
}

function getTodayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function getRemainingAiQuota(userId: string): number {
  const today = getTodayUtc();
  const entry = aiRateLimitMap.get(userId);
  if (!entry || entry.day !== today) return DAILY_AI_LIMIT;
  return Math.max(0, DAILY_AI_LIMIT - entry.count);
}

function checkAiRateLimit(userId: string): { allowed: boolean; remaining: number } {
  const today = getTodayUtc();
  const entry = aiRateLimitMap.get(userId);
  if (!entry || entry.day !== today) {
    aiRateLimitMap.set(userId, { day: today, count: 1 });
    return { allowed: true, remaining: DAILY_AI_LIMIT - 1 };
  }
  if (entry.count >= DAILY_AI_LIMIT) {
    return { allowed: false, remaining: 0 };
  }
  entry.count += 1;
  return { allowed: true, remaining: DAILY_AI_LIMIT - entry.count };
}

function checkWriteRateLimit(userId: string): boolean {
  const bucket = Math.floor(Date.now() / 60_000);
  const entry = writeRateLimitMap.get(userId);
  if (!entry || entry.minuteBucket !== bucket) {
    writeRateLimitMap.set(userId, { minuteBucket: bucket, count: 1 });
    return true;
  }
  if (entry.count >= WRITE_PER_MIN_LIMIT) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = await authenticateRequest(req.header('authorization'), req.header('cookie'));
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in again.' });
    return;
  }
  if (user.provider === 'session' && !rewindRepo.isSessionVersionValid(user.userId, user.sessionVersion)) {
    res.status(401).json({ error: 'Your session expired. Sign in again to continue.' });
    return;
  }
  req.authUser = user;
  next();
}

function enforceWriteRateLimit(req: AuthedRequest, res: Response, next: NextFunction) {
  const userId = req.authUser?.userId;
  if (!userId || !checkWriteRateLimit(userId)) {
    res.status(429).json({ error: 'Write rate limit exceeded. Slow down for a moment.' });
    return;
  }
  next();
}

function enforceSameOriginForMutations(req: Request, res: Response, next: NextFunction) {
  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    next();
    return;
  }
  const origin = req.header('origin');
  const host = req.header('x-forwarded-host') || req.header('host');
  if (origin && host) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host !== host) {
        res.status(403).json({ error: 'Cross-origin mutation rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid Origin header.' });
      return;
    }
  }
  next();
}

export function createApiRouter() {
  const router = express.Router();
  router.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Authorization, Cookie');
    next();
  });
  router.use(express.json({ limit: '64kb' }));
  router.use(enforceSameOriginForMutations);
  router.use(rejectClientSuppliedUserId);

  router.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'rewind-api' });
  });

  // Auth routes (Email + Password only)
  router.post('/auth/signup', async (req: Request, res: Response) => {
    const body = AuthPasswordSignupSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.issues[0]?.message || 'Valid email and password (8+ chars) are required.' });
      return;
    }

    const email = body.data.email.toLowerCase();
    if (!checkAuthAttemptRateLimit(req, email)) {
      await delayAuthResponse();
      res.status(429).json({ error: 'Too many attempts. Please wait a minute before trying again.' });
      return;
    }

    const captchaValid = await verifyTurnstileToken(body.data.turnstileToken, getClientIp(req));
    if (!captchaValid) {
      res.status(400).json({ error: 'Security verification failed. Please retry.' });
      return;
    }

    const record = rewindRepo.registerEmailPasswordUser(
      email,
      hashPassword(body.data.password),
      body.data.name
    );
    if (!record) {
      await delayAuthResponse();
      res.status(409).json({
        error:
          'Could not complete signup with those details. If you already have an account, try signing in or resetting your password.',
      });
      return;
    }

    const token = signSessionToken({
      userId: record.profile.id,
      email,
      name: record.profile.name,
      sessionVersion: record.sessionVersion,
    });
    res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureRequest(req)));
    res.status(201).json({
      token,
      user: { userId: record.profile.id, email, name: record.profile.name },
    });
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    const body = AuthPasswordLoginSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.issues[0]?.message || 'Valid email and password are required.' });
      return;
    }

    const email = body.data.email.toLowerCase();
    if (!checkAuthAttemptRateLimit(req, email)) {
      await delayAuthResponse();
      res.status(429).json({ error: 'Too many attempts. Please wait a minute before trying again.' });
      return;
    }

    const record = rewindRepo.findUserByEmail(email);
    if (!record || !record.passwordHash || !verifyPassword(body.data.password, record.passwordHash)) {
      await delayAuthResponse();
      res.status(401).json({ error: 'Email or password is incorrect.' });
      return;
    }

    const token = signSessionToken({
      userId: record.profile.id,
      email,
      name: record.profile.name,
      sessionVersion: record.sessionVersion,
    });
    res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureRequest(req)));
    res.json({
      token,
      user: { userId: record.profile.id, email, name: record.profile.name },
    });
  });

  router.post('/auth/forgot-password', async (req: Request, res: Response) => {
    const parsed = AuthForgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!checkAuthAttemptRateLimit(req, parsed.data.email)) {
      await delayAuthResponse();
      res.status(429).json({ error: 'Too many attempts. Please wait a minute before trying again.' });
      return;
    }
    await delayAuthResponse(100);
    res.json({ ok: true, message: 'If that email exists, we sent a reset link.' });
  });

  router.post('/auth/resend', async (req: Request, res: Response) => {
    const parsed = AuthResendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!checkAuthAttemptRateLimit(req, parsed.data.email)) {
      await delayAuthResponse();
      res.status(429).json({ error: 'Too many attempts. Please wait a minute before trying again.' });
      return;
    }
    await delayAuthResponse(100);
    res.json({
      ok: true,
      message: 'If that account is waiting for confirmation, a new email has been sent.',
    });
  });

  router.post('/auth/change-password', requireAuth, async (req: AuthedRequest, res: Response) => {
    const parsed = ChangePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input.' });
      return;
    }
    const user = req.authUser!;
    const record = rewindRepo.findUserById(user.userId);
    if (!record || !record.passwordHash || !verifyPassword(parsed.data.currentPassword, record.passwordHash)) {
      await delayAuthResponse();
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const nextVersion = rewindRepo.updatePasswordHash(user.userId, hashPassword(parsed.data.newPassword));
    const token = signSessionToken({
      userId: user.userId,
      email: record.profile.email || user.email,
      name: record.profile.name || user.name,
      sessionVersion: nextVersion,
    });
    res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureRequest(req)));
    res.json({ ok: true, token });
  });

  router.post('/auth/change-email', requireAuth, async (req: AuthedRequest, res: Response) => {
    const parsed = ChangeEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid email address.' });
      return;
    }
    const user = req.authUser!;
    const record = rewindRepo.findUserById(user.userId);
    if (record?.passwordHash) {
      if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, record.passwordHash)) {
        await delayAuthResponse();
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }
    const updated = rewindRepo.updateUserEmail(user.userId, parsed.data.newEmail);
    if (!updated) {
      res.status(409).json({ error: 'Could not update email with that address.' });
      return;
    }
    res.json({ ok: true, email: parsed.data.newEmail });
  });

  router.post('/auth/logout', (req: Request, res: Response) => {
    res.setHeader('Set-Cookie', clearSessionCookie(isSecureRequest(req)));
    res.json({ ok: true });
  });

  router.post('/auth/logout-all', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (user.provider === 'session') {
      rewindRepo.bumpSessionVersion(user.userId);
    }
    res.setHeader('Set-Cookie', clearSessionCookie(isSecureRequest(req)));
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  // Cron route (protected by CRON_SECRET, uses service-role when configured)
  const handleCarryOverCron = async (req: Request, res: Response) => {
    if (!verifyCronSecret(req.header('authorization'))) {
      res.status(401).json({ error: 'Invalid cron secret.' });
      return;
    }
    const admin = getSupabaseServiceClient();
    if (admin) {
      const { error } = await admin.rpc('run_midnight_carryover');
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ ok: true, target: 'supabase' });
      return;
    }
    const rawNow =
      req.body && typeof req.body === 'object' && typeof (req.body as { nowIso?: unknown }).nowIso === 'string'
        ? new Date(String((req.body as { nowIso: string }).nowIso))
        : new Date();
    const now = Number.isNaN(rawNow.getTime()) ? new Date() : rawNow;
    const summary = rewindRepo.runGlobalCarryOverCron(now);
    res.json({ ok: true, target: 'server-repo', ...summary });
  };
  router.post('/cron/carryover', handleCarryOverCron);
  router.get('/cron/carryover', handleCarryOverCron);

  // Protected Workspace Bootstrap (zero demo seeding — brand new users start empty)
  router.get('/workspace', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      if (sb) {
        const workspace = await getSupabaseWorkspace(sb, user.userId, user.email, user.name);
        res.json(workspace);
        return;
      }
      const workspace = rewindRepo.getWorkspace(user.userId, {
        email: user.email,
        name: user.name,
      });
      res.json(workspace);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load workspace.' });
    }
  });

  // One-time confirmed migration of pre-account local data into the authenticated user's cloud account
  router.post('/workspace/import-local', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = ImportLocalWorkspaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid local import payload.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      if (sb) {
        const workspace = await importLocalToSupabaseWorkspace(sb, user.userId, parsed.data, user.email);
        res.json(workspace);
        return;
      }
      const workspace = rewindRepo.importLocalWorkspace(user.userId, parsed.data);
      res.json(workspace);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to import local workspace.' });
    }
  });

  // Tasks API
  router.get('/tasks', requireAuth, async (req: AuthedRequest, res: Response) => {
    const parsedQuery = TaskQuerySchema.safeParse({
      quadrant: typeof req.query.quadrant === 'string' ? req.query.quadrant : undefined,
      date: typeof req.query.date === 'string' ? req.query.date : undefined,
    });
    if (!parsedQuery.success) {
      res.status(400).json({ error: parsedQuery.error.issues[0]?.message || 'Invalid task query filter.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const tasks = sb
        ? await listSupabaseTasks(sb, user.userId, parsedQuery.data)
        : rewindRepo.listTasks(user.userId, parsedQuery.data);
      res.json({ tasks });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to list tasks.' });
    }
  });

  router.post('/tasks', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateTaskInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const created = sb
        ? await createSupabaseTask(sb, user.userId, parsed.data)
        : rewindRepo.createTask(user.userId, parsed.data);
      res.status(201).json({ task: created.task, taskRepeat: created.taskRepeat });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create task.' });
    }
  });

  router.patch('/tasks/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpdateTaskInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task update.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const result = sb
        ? await updateSupabaseTask(sb, user.userId, String(req.params.id), parsed.data)
        : rewindRepo.updateTask(user.userId, String(req.params.id), parsed.data);
      if (!result) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      if (result.conflict) {
        res.status(409).json({
          error: 'Updated on another device.',
          code: 'STALE_EDIT',
          task: result.task,
        });
        return;
      }
      res.json({ task: result.task });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update task.' });
    }
  });

  router.post('/tasks/:id/move', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = MoveQuadrantInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid target quadrant.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const moved = sb
        ? await moveSupabaseTaskQuadrant(sb, user.userId, String(req.params.id), parsed.data.quadrant)
        : rewindRepo.moveTaskQuadrant(user.userId, String(req.params.id), parsed.data.quadrant);
      if (!moved) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      res.json({ task: moved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to move task.' });
    }
  });

  router.delete('/tasks/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsedScope = TaskScopeSchema.safeParse(
      typeof req.query.scope === 'string' ? req.query.scope : 'one'
    );
    if (!parsedScope.success) {
      res.status(400).json({ error: 'Invalid delete scope.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const deleted = sb
        ? await deleteSupabaseTask(sb, user.userId, String(req.params.id), parsedScope.data)
        : rewindRepo.deleteTask(user.userId, String(req.params.id), parsedScope.data);
      if (!deleted) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete task.' });
    }
  });

  // Repeating Task Rules API (pause/resume/edit/delete rule)
  router.patch('/task-repeats/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpdateRepeatRuleInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid repeat rule update.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const rule = sb
        ? await updateSupabaseTaskRepeat(sb, user.userId, String(req.params.id), parsed.data)
        : rewindRepo.updateTaskRepeat(user.userId, String(req.params.id), parsed.data);
      if (!rule) {
        res.status(404).json({ error: 'Repeat rule not found.' });
        return;
      }
      res.json({ taskRepeat: rule });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update repeat rule.' });
    }
  });

  router.delete('/task-repeats/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const ok = sb
        ? await deleteSupabaseTaskRepeat(sb, user.userId, String(req.params.id))
        : rewindRepo.deleteTaskRepeat(user.userId, String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Repeat rule not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete repeat rule.' });
    }
  });

  router.post('/tasks/carry-over', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const tasks = sb
        ? await bulkCarryOverSupabaseUser(sb, user.userId)
        : rewindRepo.bulkCarryOverUser(user.userId);
      res.json({ tasks });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to carry over tasks.' });
    }
  });

  // Habits API
  router.post('/habits', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateHabitInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid habit input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const habit = sb
        ? await createSupabaseHabit(sb, user.userId, parsed.data.name, parsed.data.targetPerDay, parsed.data.id)
        : rewindRepo.createHabit(user.userId, parsed.data.name, parsed.data.targetPerDay, parsed.data.id);
      res.status(201).json({ habit });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create habit.' });
    }
  });

  router.delete('/habits/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const ok = sb
        ? await deleteSupabaseHabit(sb, user.userId, String(req.params.id))
        : rewindRepo.deleteHabit(user.userId, String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Habit not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete habit.' });
    }
  });

  router.post('/habits/:id/log', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = LogHabitInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid habit log.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const log = sb
        ? await logSupabaseHabit(sb, user.userId, String(req.params.id), parsed.data.date, parsed.data.value)
        : rewindRepo.logHabit(user.userId, String(req.params.id), parsed.data.date, parsed.data.value);
      if (!log) {
        res.status(404).json({ error: 'Habit not found.' });
        return;
      }
      res.json({ log });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to log habit.' });
    }
  });

  // Sleep Logs API
  router.post('/sleep-logs', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = SleepLogInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sleep log payload.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const sleepLog = sb
        ? await upsertSupabaseSleepLog(sb, user.userId, parsed.data.date, parsed.data.bedtime, parsed.data.hours)
        : rewindRepo.upsertSleepLog(user.userId, parsed.data.date, parsed.data.bedtime, parsed.data.hours);
      res.json({ sleepLog });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save sleep log.' });
    }
  });

  // Goals API
  router.post('/goals', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateGoalInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid goal input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const goal = sb
        ? await createSupabaseGoal(sb, user.userId, parsed.data.title, parsed.data.category, parsed.data.weeklyTargetHours, parsed.data.id)
        : rewindRepo.createGoal(user.userId, parsed.data.title, parsed.data.category, parsed.data.weeklyTargetHours, parsed.data.id);
      res.status(201).json({ goal });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create goal.' });
    }
  });

  router.delete('/goals/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const ok = sb
        ? await deleteSupabaseGoal(sb, user.userId, String(req.params.id))
        : rewindRepo.deleteGoal(user.userId, String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Goal not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete goal.' });
    }
  });

  // Time Logs API
  router.post('/time-logs', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = TimeLogInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid time log payload.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const entry = sb
        ? await logSupabaseTimeSession(sb, user.userId, parsed.data.taskId, parsed.data.startedAt, parsed.data.endedAt, parsed.data.distractedCount ?? 0, parsed.data.id)
        : rewindRepo.logTimeSession(user.userId, parsed.data.taskId, parsed.data.startedAt, parsed.data.endedAt, parsed.data.distractedCount ?? 0, parsed.data.id);
      if (!entry) {
        res.status(404).json({ error: 'Linked task not found.' });
        return;
      }
      res.status(201).json({ timeLog: entry });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to log focus session.' });
    }
  });

  // Reviews API
  router.post('/reviews', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpsertReviewInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review payload.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const result = sb
        ? await upsertSupabaseReview(sb, user.userId, parsed.data)
        : rewindRepo.upsertReview(user.userId, parsed.data);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save review.' });
    }
  });

  // Feedback & Admin Metrics (aggregate counts only, never exposing task/habit/review content)
  router.post('/feedback', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = FeedbackInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid feedback submission.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const entry = sb
        ? await submitSupabaseFeedback(sb, user.userId, parsed.data)
        : rewindRepo.submitFeedback(user.userId, parsed.data);
      res.status(201).json({ ok: true, id: entry.id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to submit feedback.' });
    }
  });

  router.get('/admin/summary', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.json(rewindRepo.getAdminSummary());
  });

  // Reports & Settings & Export & Account Deletion
  router.get('/reports/weekly', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const ws = sb
        ? await getSupabaseWorkspace(sb, user.userId, user.email, user.name)
        : rewindRepo.getWorkspace(user.userId);
      res.json({ weeklyReport: ws.weeklyReport, cachedWeeklyInsight: ws.cachedWeeklyInsight });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load weekly report.' });
    }
  });

  router.patch('/settings', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpdateSettingsInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings update.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const profile = sb
        ? await updateSupabaseSettings(sb, user.userId, parsed.data, user.email)
        : rewindRepo.updateSettings(user.userId, parsed.data);
      res.json({ profile });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update settings.' });
    }
  });

  router.get('/export', requireAuth, async (req: AuthedRequest, res: Response) => {
    const parsedQuery = ExportQuerySchema.safeParse({
      format: typeof req.query.format === 'string' ? req.query.format : undefined,
    });
    if (!parsedQuery.success) {
      res.status(400).json({ error: 'Invalid export format. Use csv or json.' });
      return;
    }

    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const data = sb
        ? await exportSupabaseUserData(sb, user.userId, user.email)
        : rewindRepo.exportUserData(user.userId);

      if (parsedQuery.data.format === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="rewind-tasks.csv"');
        res.send(tasksToCsv(data.tasks));
        return;
      }

      res.setHeader('Content-Disposition', 'attachment; filename="rewind-export.json"');
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to export user data.' });
    }
  });

  router.delete('/account', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const confirmation =
      typeof req.body?.confirmation === 'string' ? req.body.confirmation.trim() : undefined;
    if (confirmation !== undefined) {
      const emailMatches =
        Boolean(user.email) && confirmation.toLowerCase() === user.email.toLowerCase();
      const record = rewindRepo.findUserById(user.userId);
      const pwdMatches =
        user.provider === 'session' && record?.passwordHash
          ? verifyPassword(confirmation, record.passwordHash)
          : false;
      if (!emailMatches && !pwdMatches && user.provider === 'session') {
        await delayAuthResponse();
        res.status(400).json({ error: 'Confirmation did not match your email or password.' });
        return;
      }
    }
    rewindRepo.deleteAccount(user.userId);
    const admin = getSupabaseServiceClient();
    if (admin && user.provider === 'supabase') {
      await admin.auth.admin.deleteUser(user.userId).catch(() => undefined);
    }
    res.setHeader('Set-Cookie', clearSessionCookie(isSecureRequest(req)));
    res.json({ ok: true });
  });

  // Server-only AI Routes (exclusively use process.env.GEMINI_API_KEY + daily per-user quota + caching)
  router.post('/ai/parse-tasks', requireAuth, async (req: AuthedRequest, res: Response) => {
    const parsed = ParseTasksBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input text. Provide 2 to 500 characters.' });
      return;
    }

    const userId = req.authUser!.userId;
    const cacheKey = `${parsed.data.input.toLowerCase()}::${(parsed.data.nowIso ?? getTodayUtc()).slice(0, 10)}`;
    if (parseCache.has(cacheKey)) {
      res.json({
        tasks: parseCache.get(cacheKey),
        cached: true,
        remainingQuota: getRemainingAiQuota(userId),
      });
      return;
    }

    const rate = checkAiRateLimit(userId);
    if (!rate.allowed) {
      res.status(429).json({
        error: 'Daily AI parsing limit reached (30/day). Add tasks manually or try tomorrow.',
      });
      return;
    }
    rewindRepo.recordAiCall(getTodayUtc());

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI service key is not configured on the server. Add tasks with the Urgent/Important toggles.',
      });
      return;
    }

    try {
      const referenceNow = parsed.data.nowIso || new Date().toISOString();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Reference current ISO timestamp: ${referenceNow}\nUser quick note: "${parsed.data.input}"\nSplit into 1 to 6 actionable tasks. Infer urgent (true if due within 48 hours or phrased as today/tonight/ASAP) and important (true for coursework, career, health, or meaningful projects; false for chores/pings/distractions). Set dueAt as an ISO 8601 string when a day/time is implied, or null otherwise. Estimate minutes between 10 and 120.`,
        config: {
          systemInstruction:
            'You are a concise Eisenhower matrix task extractor for students and young professionals. Never invent unrelated tasks.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                urgent: { type: Type.BOOLEAN },
                important: { type: Type.BOOLEAN },
                dueAt: { type: Type.STRING, nullable: true },
                estimateMin: { type: Type.INTEGER },
                notes: { type: Type.STRING },
              },
              required: ['title', 'urgent', 'important', 'estimateMin', 'notes'],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const validated = ParsedAiTasksResponseSchema.safeParse(JSON.parse(rawText));
      if (!validated.success) {
        res.status(502).json({ error: 'AI returned an unexpected format. Please try rephrasing.' });
        return;
      }

      parseCache.set(cacheKey, validated.data);
      res.json({ tasks: validated.data, cached: false, remainingQuota: rate.remaining });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to parse tasks with AI.';
      res.status(502).json({ error: message });
    }
  });

  router.post('/ai/weekly-insight', requireAuth, async (req: AuthedRequest, res: Response) => {
    const parsed = WeeklyInsightBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid weekly summary payload.' });
      return;
    }

    const d = parsed.data;
    const userId = req.authUser!.userId;
    const cacheKey = `${userId}:${d.weekStart}:${d.quadrantPct.Q1}-${d.quadrantPct.Q2}-${d.completionRate}-${d.totalMinutesLogged}`;
    if (insightCache.has(cacheKey)) {
      res.json({
        insightText: insightCache.get(cacheKey),
        cached: true,
        remainingQuota: getRemainingAiQuota(userId),
      });
      return;
    }

    const rate = checkAiRateLimit(userId);
    if (!rate.allowed) {
      res.status(429).json({ error: 'Daily AI limit reached. Review your quadrant metrics above.' });
      return;
    }
    rewindRepo.recordAiCall(getTodayUtc());

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({ error: 'AI service key is not configured on the server.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Weekly metrics for week starting ${d.weekStart}: Q1=${d.quadrantPct.Q1}%, Q2=${d.quadrantPct.Q2}%, Q3=${d.quadrantPct.Q3}%, Q4=${d.quadrantPct.Q4}%. Overall completion rate=${d.completionRate}%. Best day=${d.bestDay}, worst day=${d.worstDay}. Focused minutes logged=${d.totalMinutesLogged}. Write 2 crisp, practical sentences of honest coaching pushing toward Q2 planning without fluff or emojis.`,
        config: {
          systemInstruction:
            'You are a candid productivity coach for university students and young professionals. Keep advice under 45 words, zero emojis, specific to the numbers provided.',
        },
      });

      const insightText = (response.text ?? '').trim();
      if (!insightText) {
        res.status(502).json({ error: 'AI returned an empty insight.' });
        return;
      }

      insightCache.set(cacheKey, insightText);
      const sb = getSupabaseForUser(req.authUser!);
      if (sb) {
        await saveSupabaseWeeklyInsight(sb, userId, d.weekStart, insightText, d.quadrantPct, d.completionRate);
      } else {
        rewindRepo.saveWeeklyInsight(userId, d.weekStart, insightText);
      }
      res.json({ insightText, cached: false, remainingQuota: rate.remaining });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate weekly insight.';
      res.status(502).json({ error: message });
    }
  });

  return router;
}

export function createBaseApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
    if (req.secure || req.header('x-forwarded-proto') === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use('/api', createApiRouter());
  return app;
}
