import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || process.env.CRON_SECRET || EPHEMERAL_SECRET;
}

const SESSION_COOKIE_NAME = 'rewind_session';

export interface AuthSessionUser {
  userId: string;
  email: string;
  name: string;
  provider: 'supabase' | 'session';
  sessionVersion?: number;
  rawToken?: string;
}

function isValidHttpUrl(value?: string): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.hostname.includes('your-project') || parsed.hostname === 'example.supabase.co') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getSupabaseUrl(): string | undefined {
  const candidate = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL
  )?.trim();
  return isValidHttpUrl(candidate) ? candidate : undefined;
}

function getSupabaseAnonKey(): string | undefined {
  const key = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY
  )?.trim();
  if (!key || key.startsWith('MY_') || key.includes('your-')) return undefined;
  return key;
}

export function isSupabaseServerConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

export async function checkSupabaseConnection(): Promise<'ok' | 'fail'> {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) return 'fail';

  const service = getSupabaseServiceClient();
  if (service) {
    try {
      const { error } = await service.from('profiles').select('id').limit(1);
      return error ? 'fail' : 'ok';
    } catch {
      return 'fail';
    }
  }

  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(3500),
    });
    return res.ok ? 'ok' : 'fail';
  } catch {
    return 'fail';
  }
}

export function isProductionSupabaseRequired(): boolean {
  return process.env.VERCEL === '1' || process.env.REWIND_REQUIRE_SUPABASE === 'true';
}

export function createUserSupabaseClient(bearerToken?: string): SupabaseClient | null {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey || !bearerToken) return null;
  try {
    return createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      },
    });
  } catch {
    return null;
  }
}

export function getSupabaseServiceClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey || serviceRoleKey.startsWith('MY_')) return null;
  try {
    return createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  } catch {
    return null;
  }
}

export function signSessionToken(payload: {
  userId: string;
  email: string;
  name: string;
  sessionVersion?: number;
}): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const v = payload.sessionVersion ?? 1;
  const body = Buffer.from(
    JSON.stringify({ userId: payload.userId, email: payload.email, name: payload.name, v, exp })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySignedSessionToken(token: string): AuthSessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      userId: string;
      email: string;
      name: string;
      v?: number;
      exp: number;
    };
    if (!parsed.userId || Date.now() > parsed.exp) return null;
    return {
      userId: parsed.userId,
      email: parsed.email,
      name: parsed.name,
      provider: 'session',
      sessionVersion: parsed.v ?? 1,
    };
  } catch {
    return null;
  }
}

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function buildSessionCookie(token: string, isSecure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function clearSessionCookie(isSecure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export async function authenticateRequest(
  authHeader?: string,
  cookieHeader?: string
): Promise<AuthSessionUser | null> {
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookieHeader(cookieHeader);
    token = cookies[SESSION_COOKIE_NAME]?.trim() || '';
  }
  if (!token) return null;

  // 1. Try verifying HMAC session token first
  const localUser = verifySignedSessionToken(token);
  if (localUser) return localUser;

  // 2. Try verifying Supabase Auth JWT when Supabase is configured
  const admin = getSupabaseServiceClient();
  const anonUrl = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  let verifier = admin;
  if (!verifier && anonUrl && anonKey) {
    try {
      verifier = createClient(anonUrl, anonKey, { auth: { persistSession: false } });
    } catch {
      verifier = null;
    }
  }

  if (verifier) {
    const { data, error } = await verifier.auth.getUser(token);
    if (!error && data.user) {
      return {
        userId: data.user.id,
        email: data.user.email || '',
        name:
          (data.user.user_metadata?.full_name as string | undefined) ||
          data.user.email?.split('@')[0] ||
          'Student Planner',
        provider: 'supabase',
        rawToken: token,
      };
    }
  }

  return null;
}

export async function verifyTurnstileToken(token?: string, remoteIp?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({
      secret,
      response: token,
      ...(remoteIp ? { remoteip: remoteIp } : {}),
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const json = (await res.json()) as { success?: boolean };
    return Boolean(json.success);
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

export function verifyCronSecret(authHeader?: string): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected || !authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7).trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
