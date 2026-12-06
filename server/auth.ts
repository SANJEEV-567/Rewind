import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || process.env.CRON_SECRET || EPHEMERAL_SECRET;
}

export interface AuthSessionUser {
  userId: string;
  email: string;
  name: string;
  provider: 'supabase' | 'session';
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

export function getSupabaseUrl(): string | undefined {
  const candidate = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL)?.trim();
  return isValidHttpUrl(candidate) ? candidate : undefined;
}

export function getSupabaseAnonKey(): string | undefined {
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  )?.trim();
  if (!key || key.startsWith('MY_') || key.includes('your-')) return undefined;
  return key;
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

export function getSupabaseUserClient(accessToken: string): SupabaseClient | null {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) return null;
  try {
    return createClient(url, anonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
      auth: { autoRefreshToken: false, persistSession: false },
    });
  } catch {
    return null;
  }
}

export function signSessionToken(payload: { userId: string; email: string; name: string }): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySignedSessionToken(token: string): AuthSessionUser | null {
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
      exp: number;
    };
    if (!parsed.userId || Date.now() > parsed.exp) return null;
    return {
      userId: parsed.userId,
      email: parsed.email,
      name: parsed.name,
      provider: 'session',
    };
  } catch {
    return null;
  }
}

export async function authenticateBearerToken(authHeader?: string): Promise<AuthSessionUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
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
      };
    }
  }

  return null;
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
