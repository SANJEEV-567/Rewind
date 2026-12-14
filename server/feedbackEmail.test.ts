import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Server } from 'http';
import { AddressInfo } from 'net';
import { createBaseApp } from './app.js';
import {
  buildFeedbackEmailPayload,
  computeNextRetryIso,
  escapeHtml,
  FeedbackEmailDispatchPayload,
  setFeedbackEmailTransportForTest,
  stripHeaderNewlines,
} from './feedbackEmail.js';
import { rewindRepo } from './repository.js';
import { FeedbackInputSchema } from '../src/lib/sharedSchemas.js';

describe('Feedback validation, email escaping, rate limit, status transitions & retry cron', () => {
  let server: Server;
  let baseUrl: string;
  let authToken: string;
  const userEmail = `fb-user-${Date.now()}@university.edu`;
  const sentEmails: FeedbackEmailDispatchPayload[] = [];
  const prevFeedbackTo = process.env.FEEDBACK_TO_EMAIL;
  const prevCronSecret = process.env.CRON_SECRET;

  beforeAll(async () => {
    process.env.FEEDBACK_TO_EMAIL = 'owner-test-inbox@example.com';
    process.env.CRON_SECRET = 'test-feedback-cron-secret';
    const app = createBaseApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const res = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: userEmail,
        password: 'CorrectHorseBattery99!',
        name: 'Feedback Tester',
      }),
    });
    const json = (await res.json()) as { token: string };
    authToken = json.token;
  });

  afterAll(async () => {
    setFeedbackEmailTransportForTest(null);
    if (prevFeedbackTo === undefined) delete process.env.FEEDBACK_TO_EMAIL;
    else process.env.FEEDBACK_TO_EMAIL = prevFeedbackTo;
    if (prevCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevCronSecret;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    sentEmails.length = 0;
    setFeedbackEmailTransportForTest(async (payload) => {
      sentEmails.push(payload);
      return { ok: true };
    });
  });

  it('validates feedback lengths, strips control chars, escapes HTML & strips header newlines', () => {
    expect(FeedbackInputSchema.safeParse({ category: 'bug', message: 'abc' }).success).toBe(false);
    expect(
      FeedbackInputSchema.safeParse({ category: 'feedback', message: 'a'.repeat(2001) }).success
    ).toBe(false);

    const parsed = FeedbackInputSchema.parse({
      category: 'feature',
      message: '  Add\x00 shortcut\x07 for quick review  ',
      page: '/today\r\nBcc:evil@example.com',
      viewport: '1280x800',
    });
    expect(parsed.message).toBe('Add shortcut for quick review');

    expect(stripHeaderNewlines('line1\r\nBcc: attacker@evil.test\nline2')).toBe(
      'line1 Bcc: attacker@evil.test line2'
    );
    expect(escapeHtml(`<script>alert("xss") & 'test'</script>`)).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;) &amp; &#39;test&#39;&lt;/script&gt;'
    );

    const emailPayload = buildFeedbackEmailPayload(
      {
        id: 'fb-1',
        category: 'bug',
        message: 'Task button failed <img src=x onerror=alert(1)> on tablet\r\nSubject: injected',
        userId: 'u-1',
        userEmail: 'student@uni.edu\r\nBcc:bad@evil.com',
        page: '/today',
        appVersion: '1.2.3',
        userAgent: 'TestBrowser/1.0',
        viewport: '820x1180',
        createdAtIso: '2026-12-14T11:30:00.000Z',
      },
      { toEmail: 'owner-test-inbox@example.com' }
    );

    expect(emailPayload.to).toEqual(['owner-test-inbox@example.com']);
    expect(emailPayload.subject).toMatch(/^\[Rewind\] Bug:/);
    expect(emailPayload.subject).not.toMatch(/[\r\n]/);
    expect(emailPayload.reply_to).toBeUndefined(); // Suspicious CRLF/whitespace email dropped safely

    const cleanEmailPayload = buildFeedbackEmailPayload(
      {
        id: 'fb-2',
        category: 'feature',
        message: 'Valid user reply-to test message.',
        userId: 'u-2',
        userEmail: 'student@uni.edu',
        page: '/today',
        appVersion: '1.2.3',
        userAgent: 'TestBrowser/1.0',
        viewport: '820x1180',
        createdAtIso: '2026-12-14T11:30:00.000Z',
      },
      { toEmail: 'owner-test-inbox@example.com' }
    );
    expect(cleanEmailPayload.reply_to).toBe('student@uni.edu');
    expect(cleanEmailPayload.subject).toMatch(/^\[Rewind\] Idea:/);
    expect(emailPayload.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(emailPayload.html).not.toContain('<img src=x');
    expect(emailPayload.text).toContain('Time (UTC):');
    expect(emailPayload.text).toContain('Time (IST):');
    expect(emailPayload.text).toContain('Feedback ID: fb-1');
  });

  it('saves row first, sends email on Bug/Feedback/Idea, rejects honeypot, enforces 5/hr rate limit, and retries failed emails via protected cron', async () => {
    // Honeypot filled -> 400 and no email sent
    const hpRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        category: 'bug',
        message: 'Bot message that should be rejected cleanly.',
        website: 'https://spam.example.com',
      }),
    });
    expect(hpRes.status).toBe(400);
    expect(sentEmails).toHaveLength(0);

    // Email failure -> DB row is STILL saved as failed with nextRetryAt; never lost
    setFeedbackEmailTransportForTest(async () => ({ ok: false, error: 'RESEND_HTTP_503' }));
    const failedRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        category: 'bug',
        message: 'First bug submission while Resend is temporarily down.',
        page: '/matrix',
        viewport: '390x844',
      }),
    });
    expect(failedRes.status).toBe(201);
    const failedJson = (await failedRes.json()) as { ok: boolean; id: string; delivered: boolean };
    expect(failedJson.ok).toBe(true);
    expect(failedJson.delivered).toBe(false);

    const savedFailed = rewindRepo.getFeedbackById(failedJson.id);
    expect(savedFailed?.emailStatus).toBe('failed');
    expect(savedFailed?.emailAttempts).toBe(1);
    expect(savedFailed?.nextRetryAt).toBeTruthy();

    // Unauthenticated cron retry -> 401
    const unauthCron = await fetch(`${baseUrl}/api/cron/retry-feedback`, { method: 'POST' });
    expect(unauthCron.status).toBe(401);

    // Simulate backoff elapsed & email provider recovers -> cron retries and marks sent
    rewindRepo.updateFeedbackEmailStatus(failedJson.id, {
      emailStatus: 'failed',
      emailAttempts: 1,
      lastEmailError: 'RESEND_HTTP_503',
      lastAttemptAt: new Date(Date.now() - 360_000).toISOString(),
      nextRetryAt: new Date(Date.now() - 10_000).toISOString(),
    });
    setFeedbackEmailTransportForTest(async (payload) => {
      sentEmails.push(payload);
      return { ok: true };
    });

    const cronOk = await fetch(`${baseUrl}/api/cron/retry-feedback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    expect(cronOk.status).toBe(200);
    const cronJson = (await cronOk.json()) as { processed: number; sent: number; failed: number };
    expect(cronJson.sent).toBe(1);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].subject).toContain('[Rewind] Bug:');
    expect(sentEmails[0].reply_to).toBe(userEmail);
    expect(rewindRepo.getFeedbackById(failedJson.id)?.emailStatus).toBe('sent');

    // Verify backoff caps at 5 attempts cleanly
    expect(computeNextRetryIso(4)).not.toBeNull();
    expect(computeNextRetryIso(5)).toBeNull();

    // Duplicate message rejected cleanly (does not double-submit)
    const dupRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        category: 'bug',
        message: 'First bug submission while Resend is temporarily down.',
        page: '/matrix',
        viewport: '390x844',
      }),
    });
    expect(dupRes.status).toBe(429);

    // Send 4 more unique messages (reaching total 5/hr limit), then 6th triggers 429 rate limit
    for (let i = 2; i <= 5; i += 1) {
      const okRes = await fetch(`${baseUrl}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          category: i % 2 === 0 ? 'feedback' : 'feature',
          message: `Unique valid feedback submission number ${i}.`,
          page: '/today',
          viewport: '1440x900',
        }),
      });
      expect(okRes.status).toBe(201);
    }

    const limitRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        category: 'feedback',
        message: 'Sixth feedback submission in the same hour should hit limit.',
        page: '/today',
        viewport: '1440x900',
      }),
    });
    expect(limitRes.status).toBe(429);
  });
});
