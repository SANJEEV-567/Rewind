import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Server } from 'http';
import { AddressInfo } from 'net';
import { createBaseApp } from './app.js';
import { validateServerEnv } from './env.js';

describe('/api/health & server env Zod validation', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(() => {
    const app = createBaseApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('returns 200 JSON { ok, supabase, time } from /api/health without leaking secrets', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      supabase: 'ok' | 'fail';
      time: string;
    };
    expect(body.ok).toBe(true);
    expect(['ok', 'fail']).toContain(body.supabase);
    expect(Number.isNaN(Date.parse(body.time))).toBe(false);
  });

  it('returns 503 on /api/health when production Supabase is required but unconfigured', async () => {
    const prev = process.env.REWIND_REQUIRE_SUPABASE;
    process.env.REWIND_REQUIRE_SUPABASE = 'true';
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      expect(res.status).toBe(503);
      const body = (await res.json()) as { ok: boolean; supabase: string };
      expect(body.ok).toBe(false);
      expect(body.supabase).toBe('fail');
    } finally {
      if (prev === undefined) delete process.env.REWIND_REQUIRE_SUPABASE;
      else process.env.REWIND_REQUIRE_SUPABASE = prev;
    }
  });

  it('validates env vars strictly with Zod and rejects malformed URL/email', () => {
    const empty = validateServerEnv({});
    expect(empty.ok).toBe(false);
    expect(empty.missing).toContain('NEXT_PUBLIC_SUPABASE_URL');
    expect(empty.missing).toContain('FEEDBACK_TO_EMAIL');

    const bad = validateServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      FEEDBACK_TO_EMAIL: 'not-an-email',
    });
    expect(bad.ok).toBe(false);
    expect(bad.invalid).toContain('NEXT_PUBLIC_SUPABASE_URL');
    expect(bad.invalid).toContain('FEEDBACK_TO_EMAIL');

    const good = validateServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://fkzdfbutscoolodaxihn.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-valid-length',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-valid-length',
      CRON_SECRET: 'cron-secret-value',
      FEEDBACK_TO_EMAIL: 'owner@example.com',
      RESEND_API_KEY: 're_valid_test_key_value',
    });
    expect(good.ok).toBe(true);
    expect(good.missing).toEqual([]);
    expect(good.invalid).toEqual([]);
  });
});
