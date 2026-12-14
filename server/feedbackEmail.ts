export type FeedbackCategory = 'bug' | 'feedback' | 'feature';

export interface FeedbackEmailContext {
  id: string;
  category: FeedbackCategory;
  message: string;
  userId: string | null;
  userEmail?: string | null;
  page: string;
  appVersion: string;
  userAgent: string;
  viewport: string;
  createdAtIso: string;
}

export interface FeedbackEmailDispatchPayload {
  from: string;
  to: string[];
  reply_to?: string;
  subject: string;
  text: string;
  html: string;
}

export type FeedbackEmailTransport = (
  payload: FeedbackEmailDispatchPayload,
  apiKey: string
) => Promise<{ ok: boolean; error?: string }>;

let customTransportForTest: FeedbackEmailTransport | null = null;

export function setFeedbackEmailTransportForTest(transport: FeedbackEmailTransport | null): void {
  customTransportForTest = transport;
}

export function stripHeaderNewlines(value: string): string {
  return value.replace(/[\r\n\x00-\x1F\x7F]+/g, ' ').trim();
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function feedbackTypeLabel(category: FeedbackCategory): 'Bug' | 'Feedback' | 'Idea' {
  if (category === 'bug') return 'Bug';
  if (category === 'feature') return 'Idea';
  return 'Feedback';
}

export function formatUtcAndIst(createdAtIso: string): { utc: string; ist: string } {
  const date = new Date(createdAtIso);
  if (Number.isNaN(date.getTime())) {
    return { utc: createdAtIso, ist: createdAtIso };
  }
  const utc = date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
  let ist = utc;
  try {
    ist = `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date)} IST`;
  } catch {
    ist = utc;
  }
  return { utc, ist };
}

export function buildFeedbackEmailPayload(
  ctx: FeedbackEmailContext,
  options?: { toEmail?: string; fromEmail?: string }
): FeedbackEmailDispatchPayload {
  const toRaw = options?.toEmail ?? process.env.FEEDBACK_TO_EMAIL ?? '';
  const fromRaw =
    options?.fromEmail ??
    process.env.FEEDBACK_FROM_EMAIL ??
    process.env.RESEND_FROM_EMAIL ??
    'Rewind Feedback <onboarding@resend.dev>';

  const typeTag = feedbackTypeLabel(ctx.category);
  const cleanMessage = ctx.message.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').slice(0, 2000);
  const subjectSnippet = stripHeaderNewlines(cleanMessage.replace(/\s+/g, ' ')).slice(0, 60);
  const subject = stripHeaderNewlines(`[Rewind] ${typeTag}: ${subjectSnippet}`);

  const cleanUserEmail = ctx.userEmail ? stripHeaderNewlines(ctx.userEmail).slice(0, 160) : '';
  const replyTo = cleanUserEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanUserEmail)
    ? cleanUserEmail
    : undefined;

  const page = stripHeaderNewlines(ctx.page || '/today').slice(0, 120);
  const appVersion = stripHeaderNewlines(ctx.appVersion || '0.1.0').slice(0, 40);
  const userAgent = stripHeaderNewlines(ctx.userAgent || 'unknown').slice(0, 240);
  const viewport = stripHeaderNewlines(ctx.viewport || 'unknown').slice(0, 40);
  const { utc, ist } = formatUtcAndIst(ctx.createdAtIso);
  const userDisplay = ctx.userId ? `${ctx.userId}${cleanUserEmail ? ` (${cleanUserEmail})` : ''}` : cleanUserEmail || 'Anonymous visitor';

  const text = [
    `Type: ${typeTag}`,
    `Feedback ID: ${ctx.id}`,
    `User: ${userDisplay}`,
    `Page: ${page}`,
    `App Version: ${appVersion}`,
    `Viewport: ${viewport}`,
    `Device / Browser: ${userAgent}`,
    `Time (UTC): ${utc}`,
    `Time (IST): ${ist}`,
    '',
    'Message:',
    cleanMessage,
  ].join('\n');

  const html = `
<!doctype html>
<html>
  <body style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#F3F5FA; color:#101828; padding:24px; margin:0;">
    <div style="max-width:600px; margin:0 auto; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:16px; padding:24px;">
      <div style="display:inline-block; padding:4px 10px; border-radius:999px; background:#EEF2FF; color:#3347D9; font-size:12px; font-weight:700; margin-bottom:12px;">
        ${escapeHtml(typeTag)}
      </div>
      <h2 style="margin:0 0 16px; font-size:18px; line-height:1.4; color:#101828;">New Rewind feedback</h2>
      <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:16px; margin-bottom:18px; white-space:pre-wrap; font-size:14px; line-height:1.6; color:#101828;">${escapeHtml(cleanMessage)}</div>
      <table style="width:100%; border-collapse:collapse; font-size:12px; color:#475467;">
        <tr><td style="padding:4px 8px 4px 0; font-weight:600;">User</td><td style="padding:4px 0;">${escapeHtml(userDisplay)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0; font-weight:600;">Page</td><td style="padding:4px 0;">${escapeHtml(page)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0; font-weight:600;">App version</td><td style="padding:4px 0;">${escapeHtml(appVersion)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0; font-weight:600;">Viewport</td><td style="padding:4px 0;">${escapeHtml(viewport)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0; font-weight:600;">Browser</td><td style="padding:4px 0;">${escapeHtml(userAgent)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0; font-weight:600;">Time (UTC)</td><td style="padding:4px 0;">${escapeHtml(utc)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0; font-weight:600;">Time (IST)</td><td style="padding:4px 0;">${escapeHtml(ist)}</td></tr>
        <tr><td style="padding:4px 8px 4px 0; font-weight:600;">Row ID</td><td style="padding:4px 0;">${escapeHtml(ctx.id)}</td></tr>
      </table>
    </div>
  </body>
</html>`.trim();

  const payload: FeedbackEmailDispatchPayload = {
    from: stripHeaderNewlines(fromRaw),
    to: [stripHeaderNewlines(toRaw)],
    subject,
    text,
    html,
  };
  if (replyTo) payload.reply_to = replyTo;
  return payload;
}

const defaultResendTransport: FeedbackEmailTransport = async (payload, apiKey) => {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { ok: false, error: `RESEND_HTTP_${res.status}` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'RESEND_NETWORK_ERROR' };
  }
};

export async function sendFeedbackEmail(
  ctx: FeedbackEmailContext
): Promise<{ sent: boolean; errorCode?: string }> {
  const toEmail = process.env.FEEDBACK_TO_EMAIL?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();

  if (!toEmail) {
    return { sent: false, errorCode: 'MISSING_FEEDBACK_TO_EMAIL' };
  }
  if (!apiKey && !customTransportForTest) {
    return { sent: false, errorCode: 'MISSING_RESEND_API_KEY' };
  }

  const payload = buildFeedbackEmailPayload(ctx, { toEmail });
  const transport = customTransportForTest ?? defaultResendTransport;
  const result = await transport(payload, apiKey || 'test-transport-key');
  if (!result.ok) {
    return { sent: false, errorCode: result.error || 'EMAIL_DELIVERY_FAILED' };
  }
  return { sent: true };
}

export function computeNextRetryIso(attemptsAfterFailure: number, nowMs = Date.now()): string | null {
  if (attemptsAfterFailure >= 5) return null;
  const backoffMinutes = [5, 15, 45, 120][Math.max(0, attemptsAfterFailure - 1)] ?? 120;
  return new Date(nowMs + backoffMinutes * 60_000).toISOString();
}
