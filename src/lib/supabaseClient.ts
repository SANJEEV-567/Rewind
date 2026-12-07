import { createClient, SupabaseClient } from '@supabase/supabase-js';

function readEnv(key: string): string | undefined {
  const env = import.meta.env as Record<string, string | undefined>;
  const val = env[key]?.trim();
  return val || undefined;
}

function isValidHttpUrl(value?: string): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.hostname.includes('your-project') || parsed.hostname === 'example.supabase.co') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const RAW_SUPABASE_URL =
  readEnv('VITE_SUPABASE_URL') || readEnv('NEXT_PUBLIC_SUPABASE_URL');
const RAW_SUPABASE_ANON_KEY =
  readEnv('VITE_SUPABASE_ANON_KEY') ||
  readEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
  readEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');

let cachedClient: SupabaseClient | null = null;

export function isSupabaseAuthEnabled(): boolean {
  return Boolean(
    isValidHttpUrl(RAW_SUPABASE_URL) &&
      RAW_SUPABASE_ANON_KEY &&
      !RAW_SUPABASE_ANON_KEY.startsWith('MY_') &&
      !RAW_SUPABASE_ANON_KEY.includes('your-')
  );
}

export function getTurnstileSiteKey(): string | undefined {
  const key =
    readEnv('VITE_TURNSTILE_SITE_KEY') || readEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY');
  if (!key || key.startsWith('MY_') || key.includes('your-')) return undefined;
  return key;
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseAuthEnabled() || !RAW_SUPABASE_URL || !RAW_SUPABASE_ANON_KEY) return null;
  if (!cachedClient) {
    try {
      cachedClient = createClient(RAW_SUPABASE_URL, RAW_SUPABASE_ANON_KEY, {
        auth: {
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
    } catch {
      return null;
    }
  }
  return cachedClient;
}
