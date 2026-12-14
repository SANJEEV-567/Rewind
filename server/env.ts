import { z } from 'zod';

const OptionalHttpUrl = z
  .string()
  .trim()
  .refine((v) => {
    try {
      const u = new URL(v);
      return (
        (u.protocol === 'http:' || u.protocol === 'https:') &&
        !u.hostname.includes('your-project') &&
        u.hostname !== 'example.supabase.co'
      );
    } catch {
      return false;
    }
  }, 'Must be a valid Supabase HTTP/HTTPS URL');

const OptionalEmail = z.string().trim().email('Must be a valid email address');

export const ServerEnvSchema = z.object({
  SUPABASE_URL: OptionalHttpUrl.optional(),
  NEXT_PUBLIC_SUPABASE_URL: OptionalHttpUrl.optional(),
  VITE_SUPABASE_URL: OptionalHttpUrl.optional(),
  SUPABASE_ANON_KEY: z.string().trim().min(10).optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().trim().min(10).optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().trim().min(10).optional(),
  VITE_SUPABASE_ANON_KEY: z.string().trim().min(10).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(10).optional(),
  SESSION_SECRET: z.string().trim().min(16).optional(),
  CRON_SECRET: z.string().trim().min(8).optional(),
  FEEDBACK_TO_EMAIL: OptionalEmail.optional(),
  FEEDBACK_FROM_EMAIL: z.string().trim().min(3).optional(),
  RESEND_API_KEY: z.string().trim().min(5).optional(),
  GEMINI_API_KEY: z.string().trim().min(5).optional(),
  TURNSTILE_SECRET_KEY: z.string().trim().min(5).optional(),
  NEXT_PUBLIC_SITE_URL: OptionalHttpUrl.optional(),
});

export interface EnvValidationReport {
  ok: boolean;
  missing: string[];
  invalid: string[];
}

function cleanEnvValue(raw?: string): string | undefined {
  const val = raw?.trim();
  if (!val || val.startsWith('MY_') || val.includes('your-')) return undefined;
  return val;
}

export function validateServerEnv(env: NodeJS.ProcessEnv = process.env): EnvValidationReport {
  const normalized: Record<string, string | undefined> = {};
  for (const key of Object.keys(ServerEnvSchema.shape)) {
    normalized[key] = cleanEnvValue(env[key]);
  }

  const parsed = ServerEnvSchema.safeParse(normalized);
  const invalid: string[] = parsed.success
    ? []
    : parsed.error.issues.map((i) => String(i.path[0] || 'unknown'));

  const missing: string[] = [];
  if (!normalized.SUPABASE_URL && !normalized.NEXT_PUBLIC_SUPABASE_URL && !normalized.VITE_SUPABASE_URL) {
    missing.push('NEXT_PUBLIC_SUPABASE_URL');
  }
  if (
    !normalized.SUPABASE_ANON_KEY &&
    !normalized.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    !normalized.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    !normalized.VITE_SUPABASE_ANON_KEY
  ) {
    missing.push('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }
  if (!normalized.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!normalized.CRON_SECRET) missing.push('CRON_SECRET');
  if (!normalized.FEEDBACK_TO_EMAIL) missing.push('FEEDBACK_TO_EMAIL');
  if (!normalized.RESEND_API_KEY) missing.push('RESEND_API_KEY');

  return {
    ok: missing.length === 0 && invalid.length === 0,
    missing,
    invalid,
  };
}
