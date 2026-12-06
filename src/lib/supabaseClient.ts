import { createClient, SupabaseClient } from '@supabase/supabase-js';

const RAW_SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const RAW_SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

let cachedClient: SupabaseClient | null = null;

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

export function isSupabaseAuthEnabled(): boolean {
  return Boolean(
    isValidHttpUrl(RAW_SUPABASE_URL) &&
      RAW_SUPABASE_ANON_KEY &&
      !RAW_SUPABASE_ANON_KEY.startsWith('MY_') &&
      !RAW_SUPABASE_ANON_KEY.includes('your-')
  );
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseAuthEnabled() || !RAW_SUPABASE_URL || !RAW_SUPABASE_ANON_KEY) return null;
  if (!cachedClient) {
    try {
      cachedClient = createClient(RAW_SUPABASE_URL, RAW_SUPABASE_ANON_KEY, {
        auth: {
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

