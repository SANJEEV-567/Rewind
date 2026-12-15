import express, { NextFunction, Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  authenticateRequest,
  AuthSessionUser,
  buildSessionCookie,
  checkSupabaseConnection,
  clearSessionCookie,
  createUserSupabaseClient,
  getSupabaseServiceClient,
  hashPassword,
  isProductionSupabaseRequired,
  isSupabaseServerConfigured,
  signSessionToken,
  verifyCronSecret,
  verifyPassword,
  verifyTurnstileToken,
} from './auth.js';
import { validateServerEnv } from './env.js';
import {
  computeNextRetryIso,
  FeedbackEmailContext,
  sendFeedbackEmail,
} from './feedbackEmail.js';
import { rewindRepo } from './repository.js';
import {
  bulkCarryOverSupabaseUser,
  createSupabaseGoal,
  createSupabaseGroupHelp,
  createSupabaseGroupHelpReply,
  createSupabaseGroupNote,
  createSupabaseGroupSubject,
  createSupabaseGroupTask,
  createSupabaseGroupTopics,
  createSupabaseGroupUnit,
  createSupabaseHabit,
  createSupabaseStudyGroup,
  createSupabaseSyllabusSubject,
  createSupabaseSyllabusTopics,
  createSupabaseSyllabusUnit,
  createSupabaseTask,
  deleteSupabaseGoal,
  deleteSupabaseGroupNote,
  deleteSupabaseGroupSubject,
  deleteSupabaseGroupTask,
  deleteSupabaseGroupUnit,
  deleteSupabaseHabit,
  deleteSupabaseStudyGroup,
  deleteSupabaseSyllabusSubject,
  deleteSupabaseSyllabusTopic,
  deleteSupabaseSyllabusUnit,
  deleteSupabaseTask,
  deleteSupabaseTaskRepeat,
  exportSupabaseUserData,
  getSupabaseGroupWorkspace,
  getSupabaseSyllabus,
  getSupabaseWorkspace,
  importLocalToSupabaseWorkspace,
  joinSupabaseStudyGroupByCode,
  listSupabaseRetryableFeedback,
  listSupabaseStudyGroups,
  listSupabaseTasks,
  logSupabaseHabit,
  logSupabaseTimeSession,
  leaveSupabaseStudyGroup,
  moveSupabaseTaskQuadrant,
  removeSupabaseGroupMember,
  resolveSupabaseGroupHelp,
  saveSupabaseWeeklyInsight,
  submitSupabaseFeedback,
  toggleSupabaseGroupTask,
  toggleSupabaseGroupTopicHelper,
  updateSupabaseGroupTimer,
  updateSupabaseHabit,
  updateSupabaseSettings,
  updateSupabaseStudyGroup,
  updateSupabaseSyllabusSubject,
  updateSupabaseSyllabusTopic,
  upsertSupabaseGroupTopicProgress,
  updateSupabaseTask,
  updateSupabaseTaskRepeat,
  updateSupabaseFeedbackEmailStatus,
  upsertSupabaseReview,
  upsertSupabaseSleepLog,
} from './supabaseStore.js';
import { tasksToCsv } from '../src/lib/rewindLogic.js';
import { TaskScopeSchema } from '../src/types/rewind.js';
import {
  AuthForgotPasswordSchema,
  AuthPasswordLoginSchema,
  AuthPasswordSignupSchema,
  AuthSignupGuardSchema,
  ChangeEmailSchema,
  ChangePasswordSchema,
  CreateGoalInputSchema,
  CreateGroupHelpInputSchema,
  CreateGroupHelpReplyInputSchema,
  CreateGroupNoteInputSchema,
  CreateGroupTaskInputSchema,
  CreateHabitInputSchema,
  CreateStudyGroupInputSchema,
  CreateSyllabusSubjectInputSchema,
  CreateSyllabusTopicsBatchInputSchema,
  CreateSyllabusUnitInputSchema,
  CreateTaskInputSchema,
  ExportQuerySchema,
  FeedbackInputSchema,
  GroupTimerActionInputSchema,
  GroupTopicProgressInputSchema,
  ImportLocalWorkspaceSchema,
  JoinStudyGroupInputSchema,
  LogHabitInputSchema,
  MoveQuadrantInputSchema,
  ParsedAiTasksResponseSchema,
  ParseTasksBodySchema,
  ResolveGroupHelpInputSchema,
  SleepLogInputSchema,
  TaskQuerySchema,
  TimeLogInputSchema,
  ToggleGroupTopicHelperInputSchema,
  UpdateGroupTaskInputSchema,
  UpdateHabitInputSchema,
  UpdateRepeatRuleInputSchema,
  UpdateSettingsInputSchema,
  UpdateStudyGroupInputSchema,
  UpdateSyllabusSubjectInputSchema,
  UpdateSyllabusTopicInputSchema,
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
const signupIpLimitMap = new Map<string, { windowStart: number; count: number }>();
const parseCache = new Map<string, unknown[]>();
const insightCache = new Map<string, string>();

const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_IP_LIMIT = 60;
const AUTH_EMAIL_LIMIT = 10;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const SIGNUP_IP_LIMIT = 5;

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
  limit: number,
  windowMs = AUTH_WINDOW_MS
): boolean {
  const now = Date.now();
  const entry = store.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    store.set(key, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= limit) {
    return false;
  }
  entry.count += 1;
  return true;
}

function isDirectLoopback(req: Request): boolean {
  if (req.header('x-forwarded-for') || isProductionSupabaseRequired()) return false;
  const ip = req.ip || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function checkSignupIpRateLimit(req: Request): boolean {
  const limit = isDirectLoopback(req) ? 60 : SIGNUP_IP_LIMIT;
  return consumeAuthBucket(signupIpLimitMap, getClientIp(req), limit, SIGNUP_WINDOW_MS);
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
  if (isProductionSupabaseRequired() && user.provider !== 'supabase') {
    throw new Error('Live Supabase authentication is required in production.');
  }
  if (user.provider !== 'supabase') return null;
  const userClient = createUserSupabaseClient(user.rawToken);
  if (!userClient) {
    throw new Error('Supabase connection is not configured on the server.');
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
  if (isProductionSupabaseRequired() && !isSupabaseServerConfigured()) {
    res.status(503).json({ error: 'Cloud database is not configured on this deployment.' });
    return;
  }
  const user = await authenticateRequest(req.header('authorization'), req.header('cookie'));
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in again.' });
    return;
  }
  if (isProductionSupabaseRequired() && user.provider !== 'supabase') {
    res.status(401).json({ error: 'Live Supabase session is required in production.' });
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

  router.get('/health', async (_req: Request, res: Response) => {
    const supabaseConfigured = isSupabaseServerConfigured();
    const supabase = supabaseConfigured ? await checkSupabaseConnection() : 'fail';
    const requireProdDb = isProductionSupabaseRequired();
    const ok = requireProdDb ? supabase === 'ok' : true;
    res.status(ok ? 200 : 503).json({
      ok,
      service: 'rewind-api',
      supabaseConfigured,
      supabase,
      time: new Date().toISOString(),
    });
  });

  // Auth routes (Email + Password only; immediate login with no verification step)
  router.post('/auth/signup', async (req: Request, res: Response) => {
    if (isProductionSupabaseRequired()) {
      res.status(503).json({
        error: isSupabaseServerConfigured()
          ? 'Use Supabase email signup on this deployment.'
          : 'Supabase is not configured in production environment variables.',
      });
      return;
    }
    const body = AuthPasswordSignupSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.issues[0]?.message || 'Valid email and password (8+ chars) are required.' });
      return;
    }

    if (body.data.website && body.data.website.trim().length > 0) {
      res.status(400).json({ error: 'Could not complete signup. Check your details.' });
      return;
    }

    const email = body.data.email.toLowerCase();
    if (!checkSignupIpRateLimit(req) || !checkAuthAttemptRateLimit(req, email)) {
      await delayAuthResponse();
      res.status(429).json({ error: 'Too many signup attempts. Please wait and try again.' });
      return;
    }

    const captchaValid = await verifyTurnstileToken(body.data.turnstileToken, getClientIp(req));
    if (!captchaValid) {
      res.status(400).json({ error: 'Security check could not verify. Please retry.' });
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
        error: 'Try logging in instead.',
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

  // Server-side guard (5 sign-ups/IP/hour + honeypot + Turnstile) paired with Supabase client signUp
  router.post('/auth/signup-guard', async (req: Request, res: Response) => {
    const body = AuthSignupGuardSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.issues[0]?.message || 'Enter a valid email address.' });
      return;
    }
    if (body.data.website && body.data.website.trim().length > 0) {
      res.status(400).json({ error: 'Could not complete signup. Check your details.' });
      return;
    }
    if (!checkSignupIpRateLimit(req) || !checkAuthAttemptRateLimit(req, body.data.email)) {
      await delayAuthResponse();
      res.status(429).json({ error: 'Too many signup attempts. Please wait and try again.' });
      return;
    }
    const captchaValid = await verifyTurnstileToken(body.data.turnstileToken, getClientIp(req));
    if (!captchaValid) {
      res.status(400).json({ error: 'Security check could not verify. Please retry.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/auth/login-guard', async (req: Request, res: Response) => {
    const body = AuthForgotPasswordSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!checkAuthAttemptRateLimit(req, body.data.email)) {
      await delayAuthResponse();
      res.status(429).json({ error: 'Too many attempts. Please wait a minute before trying again.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/auth/config-warning', (req: Request, res: Response) => {
    const reason =
      req.body && typeof req.body === 'object' && typeof (req.body as { reason?: unknown }).reason === 'string'
        ? (req.body as { reason: string }).reason
        : 'unknown';
    if (reason === 'signup_missing_session') {
      console.warn(
        '[auth-config] WARNING: Supabase signUp returned session=null. Disable "Confirm email" in Supabase Dashboard -> Authentication -> Providers -> Email so new users sign in immediately.'
      );
    }
    res.json({ ok: true });
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    if (isProductionSupabaseRequired()) {
      res.status(503).json({
        error: isSupabaseServerConfigured()
          ? 'Use Supabase email login on this deployment.'
          : 'Supabase is not configured in production environment variables.',
      });
      return;
    }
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
    if (isProductionSupabaseRequired()) {
      res.status(503).json({ error: 'Supabase service client is required for production cron.' });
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

  router.patch('/habits/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpdateHabitInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid habit update.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const habit = sb
        ? await updateSupabaseHabit(sb, user.userId, String(req.params.id), parsed.data)
        : rewindRepo.updateHabit(user.userId, String(req.params.id), parsed.data);
      if (!habit) {
        res.status(404).json({ error: 'Habit not found.' });
        return;
      }
      res.json({ habit });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update habit.' });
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

  // Syllabus API
  router.get('/syllabus', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const payload = sb
        ? await getSupabaseSyllabus(sb, user.userId)
        : rewindRepo.getSyllabus(user.userId);
      res.json(payload);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load syllabus.' });
    }
  });

  router.post('/syllabus/subjects', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateSyllabusSubjectInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subject input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const subject = sb
        ? await createSupabaseSyllabusSubject(sb, user.userId, parsed.data.title, parsed.data.examDate ?? null, parsed.data.id)
        : rewindRepo.createSyllabusSubject(user.userId, parsed.data.title, parsed.data.examDate ?? null, parsed.data.id);
      res.status(201).json({ subject });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create subject.' });
    }
  });

  router.patch('/syllabus/subjects/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpdateSyllabusSubjectInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subject update.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const subject = sb
        ? await updateSupabaseSyllabusSubject(sb, user.userId, String(req.params.id), parsed.data)
        : rewindRepo.updateSyllabusSubject(user.userId, String(req.params.id), parsed.data);
      if (!subject) {
        res.status(404).json({ error: 'Subject not found.' });
        return;
      }
      res.json({ subject });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update subject.' });
    }
  });

  router.delete('/syllabus/subjects/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const ok = sb
        ? await deleteSupabaseSyllabusSubject(sb, user.userId, String(req.params.id))
        : rewindRepo.deleteSyllabusSubject(user.userId, String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Subject not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete subject.' });
    }
  });

  router.post('/syllabus/units', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateSyllabusUnitInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid unit input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const result = sb
        ? await createSupabaseSyllabusUnit(sb, user.userId, parsed.data.subjectId, parsed.data.title, parsed.data.topics ?? [], parsed.data.id)
        : rewindRepo.createSyllabusUnit(user.userId, parsed.data.subjectId, parsed.data.title, parsed.data.topics ?? [], parsed.data.id);
      if (!result) {
        res.status(404).json({ error: 'Subject not found.' });
        return;
      }
      res.status(201).json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create unit.' });
    }
  });

  router.delete('/syllabus/units/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const ok = sb
        ? await deleteSupabaseSyllabusUnit(sb, user.userId, String(req.params.id))
        : rewindRepo.deleteSyllabusUnit(user.userId, String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Unit not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete unit.' });
    }
  });

  router.post('/syllabus/topics', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateSyllabusTopicsBatchInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid topics input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const topics = sb
        ? await createSupabaseSyllabusTopics(sb, user.userId, parsed.data.unitId, parsed.data.titles)
        : rewindRepo.createSyllabusTopics(user.userId, parsed.data.unitId, parsed.data.titles);
      if (!topics) {
        res.status(404).json({ error: 'Unit not found.' });
        return;
      }
      res.status(201).json({ topics });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to add topics.' });
    }
  });

  router.patch('/syllabus/topics/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpdateSyllabusTopicInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid topic update.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const topic = sb
        ? await updateSupabaseSyllabusTopic(sb, user.userId, String(req.params.id), parsed.data)
        : rewindRepo.updateSyllabusTopic(user.userId, String(req.params.id), parsed.data);
      if (!topic) {
        res.status(404).json({ error: 'Topic not found.' });
        return;
      }
      res.json({ topic });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update topic.' });
    }
  });

  router.delete('/syllabus/topics/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const ok = sb
        ? await deleteSupabaseSyllabusTopic(sb, user.userId, String(req.params.id))
        : rewindRepo.deleteSyllabusTopic(user.userId, String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Topic not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete topic.' });
    }
  });

  // Study Groups API (Stage 2)
  router.get('/groups', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const groups = sb
        ? await listSupabaseStudyGroups(sb, user.userId)
        : rewindRepo.listStudyGroups(user.userId);
      res.json({ groups });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load groups.' });
    }
  });

  router.post('/groups', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateStudyGroupInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const group = sb
        ? await createSupabaseStudyGroup(sb, user.userId, parsed.data.name, parsed.data.nextSessionAt ?? null)
        : rewindRepo.createStudyGroup(user.userId, parsed.data.name, parsed.data.nextSessionAt ?? null);
      res.status(201).json({ group });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create group.' });
    }
  });

  router.post('/groups/join', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = JoinStudyGroupInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid invite code.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const group = sb
        ? await joinSupabaseStudyGroupByCode(sb, user.userId, parsed.data.inviteCode)
        : rewindRepo.joinStudyGroupByCode(user.userId, parsed.data.inviteCode);
      if (!group) {
        res.status(404).json({ error: 'Invite code not found.' });
        return;
      }
      res.json({ group });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to join group.' });
    }
  });

  router.patch('/groups/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpdateStudyGroupInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group update.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      if (sb) {
        const group = await updateSupabaseStudyGroup(sb, user.userId, String(req.params.id), parsed.data);
        if (!group) {
          res.status(404).json({ error: 'Group not found or owner permission required.' });
          return;
        }
        res.json({ group });
      } else {
        const out = rewindRepo.updateStudyGroup(user.userId, String(req.params.id), parsed.data);
        if (out.forbidden) {
          res.status(403).json({ error: 'Only the group owner can edit group settings.' });
          return;
        }
        if (!out.group) {
          res.status(404).json({ error: 'Group not found.' });
          return;
        }
        res.json({ group: out.group });
      }
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update group.' });
    }
  });

  router.delete('/groups/:id/leave', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const result = sb
        ? await leaveSupabaseStudyGroup(sb, user.userId, String(req.params.id))
        : rewindRepo.leaveStudyGroup(user.userId, String(req.params.id));
      if (!result.ok) {
        res.status(result.reason === 'owner_cannot_leave' ? 400 : 404).json({
          error: result.reason === 'owner_cannot_leave' ? 'Group owner must delete the group.' : 'Membership not found.',
        });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to leave group.' });
    }
  });

  router.delete('/groups/:id', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    try {
      const ok = sb
        ? await deleteSupabaseStudyGroup(sb, user.userId, String(req.params.id))
        : rewindRepo.deleteStudyGroup(user.userId, String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Group not found or owner permission required.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete group.' });
    }
  });

  // Group Workspace + Shared Syllabus + Progress API (Stage 3)
  router.get('/groups/:id/workspace', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    try {
      const ws = sb
        ? await getSupabaseGroupWorkspace(sb, user.userId, groupId)
        : rewindRepo.getGroupWorkspace(user.userId, groupId);
      if (!ws) {
        res.status(404).json({ error: 'Group not found or access denied.' });
        return;
      }
      res.json(ws);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load group.' });
    }
  });

  router.post('/groups/:id/syllabus/subjects', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateSyllabusSubjectInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subject input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    try {
      if (sb) {
        const subject = await createSupabaseGroupSubject(sb, user.userId, groupId, parsed.data.title, parsed.data.examDate ?? null);
        res.status(201).json({ subject });
      } else {
        const out = rewindRepo.createGroupSubject(user.userId, groupId, parsed.data.title, parsed.data.examDate ?? null);
        if (out.forbidden) {
          res.status(403).json({ error: 'Only the group owner can edit the shared syllabus.' });
          return;
        }
        if (!out.subject) {
          res.status(404).json({ error: 'Group not found or access denied.' });
          return;
        }
        res.status(201).json({ subject: out.subject });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create shared subject.';
      res.status(msg.includes('row-level security') ? 403 : 500).json({ error: msg });
    }
  });

  router.delete('/groups/:id/syllabus/subjects/:subjectId', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const subjectId = String(req.params.subjectId);
    try {
      if (sb) {
        const ok = await deleteSupabaseGroupSubject(sb, groupId, subjectId);
        if (!ok) {
          res.status(404).json({ error: 'Shared subject not found or owner permission required.' });
          return;
        }
        res.json({ ok: true });
      } else {
        const out = rewindRepo.deleteGroupSubject(user.userId, groupId, subjectId);
        if (out.forbidden) {
          res.status(403).json({ error: 'Only the group owner can delete shared syllabus items.' });
          return;
        }
        if (!out.ok) {
          res.status(404).json({ error: 'Shared subject not found.' });
          return;
        }
        res.json({ ok: true });
      }
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete shared subject.' });
    }
  });

  router.post('/groups/:id/syllabus/units', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateSyllabusUnitInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid unit input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    try {
      if (sb) {
        const result = await createSupabaseGroupUnit(sb, user.userId, groupId, parsed.data.subjectId, parsed.data.title, parsed.data.topics ?? []);
        res.status(201).json(result);
      } else {
        const result = rewindRepo.createGroupUnit(user.userId, groupId, parsed.data.subjectId, parsed.data.title, parsed.data.topics ?? []);
        if (!result) {
          res.status(404).json({ error: 'Group or subject not found.' });
          return;
        }
        if (result.forbidden) {
          res.status(403).json({ error: 'Only the group owner can edit the shared syllabus.' });
          return;
        }
        res.status(201).json({ unit: result.unit, topics: result.topics });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to add shared unit.';
      res.status(msg.includes('row-level security') ? 403 : 500).json({ error: msg });
    }
  });

  router.delete('/groups/:id/syllabus/units/:unitId', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const unitId = String(req.params.unitId);
    try {
      if (sb) {
        const ok = await deleteSupabaseGroupUnit(sb, groupId, unitId);
        if (!ok) {
          res.status(404).json({ error: 'Unit not found or owner permission required.' });
          return;
        }
        res.json({ ok: true });
      } else {
        const out = rewindRepo.deleteGroupUnit(user.userId, groupId, unitId);
        if (out.forbidden) {
          res.status(403).json({ error: 'Only the group owner can edit the shared syllabus.' });
          return;
        }
        if (!out.ok) {
          res.status(404).json({ error: 'Unit not found.' });
          return;
        }
        res.json({ ok: true });
      }
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete shared unit.' });
    }
  });

  router.post('/groups/:id/syllabus/topics', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateSyllabusTopicsBatchInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid topics input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    try {
      if (sb) {
        const topics = await createSupabaseGroupTopics(sb, user.userId, groupId, parsed.data.unitId, parsed.data.titles);
        res.status(201).json({ topics });
      } else {
        const out = rewindRepo.createGroupTopics(user.userId, groupId, parsed.data.unitId, parsed.data.titles);
        if (out.forbidden) {
          res.status(403).json({ error: 'Only the group owner can add shared syllabus topics.' });
          return;
        }
        if (!out.topics) {
          res.status(404).json({ error: 'Group or unit not found.' });
          return;
        }
        res.status(201).json({ topics: out.topics });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to add shared topics.';
      res.status(msg.includes('row-level security') ? 403 : 500).json({ error: msg });
    }
  });

  router.patch('/groups/:id/syllabus/topics/:topicId/progress', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = GroupTopicProgressInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid progress status.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const topicId = String(req.params.topicId);
    try {
      if (sb) {
        const progress = await upsertSupabaseGroupTopicProgress(sb, user.userId, groupId, topicId, parsed.data.status);
        res.json({ progress });
      } else {
        const progress = rewindRepo.upsertGroupTopicProgress(user.userId, groupId, topicId, parsed.data.status);
        if (!progress) {
          res.status(404).json({ error: 'Group or topic not found.' });
          return;
        }
        res.json({ progress });
      }
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save progress.' });
    }
  });

  // Group Collaboration API (Stage 4: Tasks, Notes/Links, Synced Timer, "I'm stuck" Help)
  router.post('/groups/:id/tasks', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateGroupTaskInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group task.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    try {
      const task = sb
        ? await createSupabaseGroupTask(sb, user.userId, groupId, parsed.data.title)
        : rewindRepo.createGroupTask(user.userId, groupId, parsed.data.title);
      if (!task) {
        res.status(404).json({ error: 'Group not found or access denied.' });
        return;
      }
      res.status(201).json({ task });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create group task.' });
    }
  });

  router.patch('/groups/:id/tasks/:taskId', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = UpdateGroupTaskInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task state.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const taskId = String(req.params.taskId);
    try {
      const task = sb
        ? await toggleSupabaseGroupTask(sb, user.userId, groupId, taskId, parsed.data.done)
        : rewindRepo.toggleGroupTask(user.userId, groupId, taskId, parsed.data.done);
      if (!task) {
        res.status(404).json({ error: 'Group task not found.' });
        return;
      }
      res.json({ task });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update task.' });
    }
  });

  router.delete('/groups/:id/tasks/:taskId', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const taskId = String(req.params.taskId);
    try {
      const ok = sb
        ? await deleteSupabaseGroupTask(sb, groupId, taskId)
        : rewindRepo.deleteGroupTask(user.userId, groupId, taskId);
      if (!ok) {
        res.status(404).json({ error: 'Group task not found or permission denied.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete task.' });
    }
  });

  router.post('/groups/:id/notes', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateGroupNoteInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid note input.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    try {
      const note = sb
        ? await createSupabaseGroupNote(sb, user.userId, groupId, parsed.data.title, parsed.data.body, parsed.data.linkUrl ?? null)
        : rewindRepo.createGroupNote(user.userId, groupId, parsed.data.title, parsed.data.body, parsed.data.linkUrl ?? null);
      if (!note) {
        res.status(404).json({ error: 'Group not found or access denied.' });
        return;
      }
      res.status(201).json({ note });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to add note.' });
    }
  });

  router.delete('/groups/:id/notes/:noteId', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const noteId = String(req.params.noteId);
    try {
      const ok = sb
        ? await deleteSupabaseGroupNote(sb, groupId, noteId)
        : rewindRepo.deleteGroupNote(user.userId, groupId, noteId);
      if (!ok) {
        res.status(404).json({ error: 'Note not found or permission denied.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete note.' });
    }
  });

  router.post('/groups/:id/timer', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = GroupTimerActionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid timer action.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    try {
      const timer = sb
        ? await updateSupabaseGroupTimer(sb, user.userId, groupId, parsed.data)
        : rewindRepo.updateGroupTimer(user.userId, groupId, parsed.data);
      if (!timer) {
        res.status(404).json({ error: 'Group not found or access denied.' });
        return;
      }
      res.json({ timer });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update group timer.' });
    }
  });

  router.post('/groups/:id/help', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateGroupHelpInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid help request.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    try {
      const help = sb
        ? await createSupabaseGroupHelp(sb, user.userId, groupId, parsed.data.topicId, parsed.data.note)
        : rewindRepo.createGroupHelp(user.userId, groupId, parsed.data.topicId, parsed.data.note);
      if (!help) {
        res.status(404).json({ error: 'Group or topic not found.' });
        return;
      }
      res.status(201).json({ help });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to send help ping.' });
    }
  });

  router.post('/groups/:id/help/:helpId/replies', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = CreateGroupHelpReplyInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Reply cannot be empty.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const helpId = String(req.params.helpId);
    try {
      const reply = sb
        ? await createSupabaseGroupHelpReply(sb, user.userId, groupId, helpId, parsed.data.message)
        : rewindRepo.createGroupHelpReply(user.userId, groupId, helpId, parsed.data.message);
      if (!reply) {
        res.status(404).json({ error: 'Help request not found.' });
        return;
      }
      res.status(201).json({ reply });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to post reply.' });
    }
  });

  router.patch('/groups/:id/help/:helpId', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = ResolveGroupHelpInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid resolve state.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const helpId = String(req.params.helpId);
    try {
      const ok = sb
        ? await resolveSupabaseGroupHelp(sb, groupId, helpId, parsed.data.resolved)
        : rewindRepo.resolveGroupHelp(user.userId, groupId, helpId, parsed.data.resolved);
      if (!ok) {
        res.status(404).json({ error: 'Help request not found or permission denied.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update help request.' });
    }
  });

  router.delete('/groups/:id/members/:memberUserId', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const targetUserId = String(req.params.memberUserId);
    try {
      const result = sb
        ? await removeSupabaseGroupMember(sb, user.userId, groupId, targetUserId)
        : rewindRepo.removeGroupMember(user.userId, groupId, targetUserId);
      if (!result.ok) {
        if (result.reason === 'forbidden') {
          res.status(403).json({ error: 'Only the group owner can remove members.' });
          return;
        }
        if (result.reason === 'cannot_remove_owner') {
          res.status(400).json({ error: 'Owner cannot remove themselves.' });
          return;
        }
        res.status(404).json({ error: 'Group or member not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to remove member.' });
    }
  });

  router.post('/groups/:id/syllabus/topics/:topicId/helper', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = ToggleGroupTopicHelperInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid helper payload.' });
      return;
    }
    const user = req.authUser!;
    const sb = getSupabaseForUser(user);
    const groupId = String(req.params.id);
    const topicId = String(req.params.topicId);
    try {
      const result = sb
        ? await toggleSupabaseGroupTopicHelper(sb, user.userId, groupId, topicId, parsed.data.canHelp, parsed.data.note)
        : rewindRepo.toggleGroupTopicHelper(user.userId, groupId, topicId, parsed.data.canHelp, parsed.data.note);
      if (!result) {
        res.status(404).json({ error: 'Group or topic not found.' });
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update helper status.' });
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

  const feedbackHourMap = new Map<string, { windowStart: number; count: number }>();
  const feedbackDayMap = new Map<string, { windowStart: number; count: number }>();
  const feedbackDupMap = new Map<string, number>();

  const checkFeedbackSpamAndLimits = (userId: string, ip: string, message: string): string | null => {
    const now = Date.now();
    const hourMs = 60 * 60 * 1000;
    const dayMs = 24 * hourMs;
    const buckets: { key: string; hourMax: number; dayMax: number }[] = [
      { key: `u:${userId}`, hourMax: 5, dayMax: 20 },
      { key: `ip:${ip}`, hourMax: 20, dayMax: 80 },
    ];

    for (const b of buckets) {
      const h = feedbackHourMap.get(b.key);
      if (h && now - h.windowStart < hourMs && h.count >= b.hourMax) {
        return 'Too many submissions. Try again later.';
      }
      const d = feedbackDayMap.get(b.key);
      if (d && now - d.windowStart < dayMs && d.count >= b.dayMax) {
        return 'Daily feedback limit reached. Try tomorrow.';
      }
    }

    const dupKey = `${userId}:${message.toLowerCase()}`;
    const lastDup = feedbackDupMap.get(dupKey);
    if (lastDup && now - lastDup < 10 * 60 * 1000) {
      return 'Already sent. Thank you.';
    }

    for (const b of buckets) {
      const h = feedbackHourMap.get(b.key);
      if (!h || now - h.windowStart >= hourMs) {
        feedbackHourMap.set(b.key, { windowStart: now, count: 1 });
      } else {
        h.count += 1;
      }
      const d = feedbackDayMap.get(b.key);
      if (!d || now - d.windowStart >= dayMs) {
        feedbackDayMap.set(b.key, { windowStart: now, count: 1 });
      } else {
        d.count += 1;
      }
    }
    feedbackDupMap.set(dupKey, now);
    return null;
  };

  const deliverAndTrackFeedback = async (
    ctx: FeedbackEmailContext,
    previousAttempts: number,
    useSupabase: boolean
  ): Promise<'sent' | 'failed'> => {
    const attempts = previousAttempts + 1;
    const nowIso = new Date().toISOString();
    const result = await sendFeedbackEmail(ctx);
    const emailStatus: 'sent' | 'failed' = result.sent ? 'sent' : 'failed';
    const nextRetryAt = result.sent ? null : computeNextRetryIso(attempts);
    const statusPatch = {
      emailStatus,
      emailAttempts: attempts,
      lastEmailError: result.sent ? null : result.errorCode ?? 'EMAIL_DELIVERY_FAILED',
      lastAttemptAt: nowIso,
      nextRetryAt,
    };

    if (useSupabase) {
      const admin = getSupabaseServiceClient();
      if (admin) {
        await updateSupabaseFeedbackEmailStatus(admin, ctx.id, statusPatch).catch((err) => {
          console.error('[feedback] status update failed:', {
            id: ctx.id,
            reason: err instanceof Error ? err.message : 'unknown',
          });
        });
      }
    } else {
      rewindRepo.updateFeedbackEmailStatus(ctx.id, statusPatch);
    }

    if (!result.sent) {
      console.error('[feedback] email delivery deferred:', {
        id: ctx.id,
        attempts,
        errorCode: statusPatch.lastEmailError,
      });
    }
    return emailStatus;
  };

  // Feedback & Admin Metrics (aggregate counts only, never exposing task/habit/review content)
  router.post('/feedback', requireAuth, enforceWriteRateLimit, async (req: AuthedRequest, res: Response) => {
    const parsed = FeedbackInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Write 5 to 2000 characters.' });
      return;
    }
    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      res.status(400).json({ error: 'Invalid feedback submission.' });
      return;
    }

    const user = req.authUser!;
    const ip = getClientIp(req);
    const limitMsg = checkFeedbackSpamAndLimits(user.userId, ip, parsed.data.message);
    if (limitMsg) {
      res.status(429).json({ error: limitMsg });
      return;
    }

    const appVersion = process.env.APP_VERSION || process.env.npm_package_version || '0.1.0';
    const userAgent = String(req.header('user-agent') || 'unknown').slice(0, 240);
    const sb = getSupabaseForUser(user);

    try {
      const saved = sb
        ? await submitSupabaseFeedback(sb, user.userId, {
            category: parsed.data.category,
            message: parsed.data.message,
            page: parsed.data.page,
            viewport: parsed.data.viewport,
            appVersion,
            userAgent,
          })
        : rewindRepo.submitFeedback(user.userId, {
            category: parsed.data.category,
            message: parsed.data.message,
            page: parsed.data.page,
            viewport: parsed.data.viewport,
            appVersion,
            userAgent,
            userEmail: user.email,
          });

      const emailStatus = await deliverAndTrackFeedback(
        {
          id: saved.id,
          category: parsed.data.category,
          message: parsed.data.message,
          userId: user.userId,
          userEmail: user.email,
          page: parsed.data.page,
          appVersion,
          userAgent,
          viewport: parsed.data.viewport,
          createdAtIso: saved.createdAt,
        },
        0,
        Boolean(sb)
      );

      res.status(201).json({ ok: true, id: saved.id, delivered: emailStatus === 'sent' });
    } catch (err) {
      console.error('[feedback] save failed:', {
        reason: err instanceof Error ? err.message : 'unknown',
      });
      res.status(500).json({ error: 'Could not save feedback. Try again.' });
    }
  });

  const handleRetryFeedbackCron = async (req: Request, res: Response) => {
    if (!verifyCronSecret(req.header('authorization'))) {
      res.status(401).json({ error: 'Invalid cron secret.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const admin = getSupabaseServiceClient();
    if (admin) {
      try {
        const rows = await listSupabaseRetryableFeedback(admin, nowIso, 20);
        let sentCount = 0;
        let failedCount = 0;
        for (const row of rows) {
          let userEmail = row.contactEmail;
          if (!userEmail && row.userId) {
            const authUser = await admin.auth.admin.getUserById(row.userId).catch(() => null);
            userEmail = authUser?.data?.user?.email ?? null;
          }
          const status = await deliverAndTrackFeedback(
            {
              id: row.id,
              category: row.category,
              message: row.message,
              userId: row.userId,
              userEmail,
              page: row.page,
              appVersion: row.appVersion,
              userAgent: row.userAgent,
              viewport: row.viewport,
              createdAtIso: row.createdAt,
            },
            row.emailAttempts,
            true
          );
          if (status === 'sent') sentCount += 1;
          else failedCount += 1;
        }
        res.json({ ok: true, target: 'supabase', processed: rows.length, sent: sentCount, failed: failedCount });
        return;
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Retry batch failed.' });
        return;
      }
    }

    if (isProductionSupabaseRequired()) {
      res.status(503).json({ error: 'Supabase service client is required for production cron.' });
      return;
    }

    const rows = rewindRepo.listRetryableFeedback(nowIso, 20);
    let sentCount = 0;
    let failedCount = 0;
    for (const row of rows) {
      const status = await deliverAndTrackFeedback(
        {
          id: row.id,
          category: row.category,
          message: row.message,
          userId: row.userId,
          userEmail: row.userEmail ?? (row.userId ? rewindRepo.getWorkspace(row.userId).profile.email : undefined),
          page: row.page,
          appVersion: row.appVersion,
          userAgent: row.userAgent,
          viewport: row.viewport,
          createdAtIso: row.createdAt,
        },
        row.emailAttempts,
        false
      );
      if (status === 'sent') sentCount += 1;
      else failedCount += 1;
    }
    res.json({ ok: true, target: 'server-repo', processed: rows.length, sent: sentCount, failed: failedCount });
  };
  router.post('/cron/retry-feedback', handleRetryFeedbackCron);
  router.get('/cron/retry-feedback', handleRetryFeedbackCron);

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
  const envReport = validateServerEnv();
  if (!envReport.ok && process.env.NODE_ENV !== 'test') {
    const parts: string[] = [];
    if (envReport.missing.length > 0) parts.push(`missing=[${envReport.missing.join(', ')}]`);
    if (envReport.invalid.length > 0) parts.push(`invalid=[${envReport.invalid.join(', ')}]`);
    console.warn(`[env] Configuration check warning: ${parts.join(' ')}`);
  }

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
