import { z } from 'zod';

const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).optional(),
  VERCEL: z.string().optional(),
  SUPABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional(),
  VITE_SUPABASE_URL: z.string().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
  VITE_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SESSION_SECRET: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
});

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

function cleanSecret(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.startsWith('MY_') || trimmed.includes('your-')) {
    return undefined;
  }
  return trimmed;
}

export interface ValidatedServerEnv {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  supabaseServiceRoleKey?: string;
  sessionSecret?: string;
  cronSecret?: string;
  turnstileSecretKey?: string;
  geminiApiKey?: string;
  isProduction: boolean;
  warnings: string[];
}

let loggedOnce = false;

export function getValidatedServerEnv(): ValidatedServerEnv {
  const parsed = ServerEnvSchema.safeParse(process.env);
  const raw = parsed.success ? parsed.data : {};
  const warnings: string[] = [];

  const urlCandidates = [
    raw.SUPABASE_URL,
    raw.NEXT_PUBLIC_SUPABASE_URL,
    raw.VITE_SUPABASE_URL,
  ];
  const rawUrl = urlCandidates.find((v) => Boolean(v?.trim()));
  const supabaseUrl = isValidHttpUrl(rawUrl) ? rawUrl.trim() : undefined;
  if (rawUrl && !supabaseUrl) {
    warnings.push('Supabase URL env var is not a valid https URL; falling back to local store.');
  }

  const supabaseAnonKey =
    cleanSecret(raw.SUPABASE_ANON_KEY) ||
    cleanSecret(raw.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    cleanSecret(raw.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    cleanSecret(raw.VITE_SUPABASE_ANON_KEY);

  const supabaseServiceRoleKey = cleanSecret(raw.SUPABASE_SERVICE_ROLE_KEY);
  const sessionSecret = cleanSecret(raw.SESSION_SECRET) || cleanSecret(raw.CRON_SECRET);
  const cronSecret = cleanSecret(raw.CRON_SECRET);
  const turnstileSecretKey = cleanSecret(raw.TURNSTILE_SECRET_KEY);
  const geminiApiKey = cleanSecret(raw.GEMINI_API_KEY);
  const isProduction = raw.NODE_ENV === 'production' || Boolean(raw.VERCEL);

  if (isProduction && !supabaseUrl) {
    warnings.push('No valid SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL configured in production.');
  }
  if (isProduction && supabaseUrl && !supabaseAnonKey) {
    warnings.push('Supabase URL is set without NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_ANON_KEY.');
  }
  if (isProduction && !sessionSecret) {
    warnings.push('SESSION_SECRET is missing; ephemeral signing key will not persist across cold starts.');
  }

  if (!loggedOnce && warnings.length > 0 && raw.NODE_ENV !== 'test') {
    loggedOnce = true;
    for (const msg of warnings) {
      console.warn(`[rewind:env] ${msg}`);
    }
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    sessionSecret,
    cronSecret,
    turnstileSecretKey,
    geminiApiKey,
    isProduction,
    warnings,
  };
}
