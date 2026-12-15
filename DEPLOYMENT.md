# REWIND Deployment & Supabase Connection Guide

Architecture: React 19 + Vite 8 + Tailwind CSS v4 SPA (`dist/`) paired with an Express API (`api/index.ts` -> `server/app.ts`) deployed on Vercel (`rewind-os` / `https://rewind-os-smoky.vercel.app`) and backed by Supabase (`fkzdfbutscoolodaxihn`).

---

## 1. Environment Variables (Names Only — Never Commit Values)

Set identically in Vercel **Production** and **Preview**, and locally in `.env.local` (git-ignored):

### Public Browser-Safe Variables (`NEXT_PUBLIC_*` / `VITE_*`)
- `NEXT_PUBLIC_SITE_URL` (`https://rewind-os-smoky.vercel.app`)
- `NEXT_PUBLIC_SUPABASE_URL` (`https://fkzdfbutscoolodaxihn.supabase.co`)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY`)
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (optional Cloudflare Turnstile)

> Changing any `NEXT_PUBLIC_*` / `VITE_*` value requires a **redeploy**, because Vite inlines them at build time.

### Server-Only Secrets (Never prefix with `NEXT_PUBLIC_` or `VITE_`)
- `SUPABASE_URL` (`https://fkzdfbutscoolodaxihn.supabase.co`)
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (admin deletion, carry-over cron, feedback status updates & retries)
- `FEEDBACK_TO_EMAIL` (destination inbox for bug/feedback/idea emails)
- `RESEND_API_KEY` (server email dispatch)
- `FEEDBACK_FROM_EMAIL` (optional verified sender; defaults to Resend onboarding sender)
- `CRON_SECRET` (`Authorization: Bearer ...` guard for `/api/cron/*`)
- `SESSION_SECRET` (HMAC session fallback when running without Supabase)
- `GEMINI_API_KEY` (AI task split & weekly insight)
- `TURNSTILE_SECRET_KEY` (optional server Turnstile check)

---

## 2. Supabase Auth & Database Setup (`fkzdfbutscoolodaxihn`)

1. **Authentication -> Providers:**
   - Enable **Email** (Email + Password). Disable unused social/OTP providers.
   - Set **Confirm email OFF** in production AND dev/preview so new sign-ups receive an active session immediately and redirect straight to `/welcome` with no email confirmation gate.
   - Keep bot/abuse protections active: server-side signup rate limit (`5` sign-ups/IP/hour via `/api/auth/signup-guard` and `/api/auth/signup`), hidden honeypot field (`website`), and optional Cloudflare Turnstile (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`).
   - Users can optionally trigger email verification later from **Settings -> Account** without blocking app access; changing account email re-authenticates via current password and triggers verification on the new email.
2. **Authentication -> URL Configuration:**
   - **Site URL:** `https://rewind-os-smoky.vercel.app`
   - **Redirect URLs:**
     - `https://rewind-os-smoky.vercel.app/**`
     - `https://*-sanjeev-be87.vercel.app/**`
     - `http://localhost:3000/**`
     - `https://rewind-os-smoky.vercel.app/auth/callback`
     - `https://rewind-os-smoky.vercel.app/reset-password`
3. **Authentication -> Password Settings:**
   - Minimum length `>= 8` characters; enable **Leaked password protection**.
4. **Custom SMTP:** Configure Resend SMTP in Supabase Auth for production email volume limits.

---

## 3. Migrations & Schema Cache Protocol

1. Always keep a separate `rewind-dev` Supabase project for testing migrations before promoting to production (`fkzdfbutscoolodaxihn`).
2. Confirm a recent database backup/snapshot exists before migrating production.
3. Apply migrations in order (`supabase/migrations/0001_init.sql` through `0019_feedback_email_delivery.sql`) **before** deploying code that depends on new columns/tables.
4. Reload PostgREST API schema cache immediately after migrating:
   ```sql
   notify pgrst, 'reload schema';
   ```
5. Verify RLS is enabled and forced on every table in `public` (`npm run check:schema`).

---

## 4. Vercel Settings & Crons (`rewind-os`)

- **Build Command:** `npm run build` (`vite build && check-text-budget && check-bundle-secrets`)
- **Output Directory:** `dist`
- **Node Version:** `22.x` (matches `package.json` `engines.node`)
- **Deployment Protection:** Disabled on public production domain `rewind-os-smoky.vercel.app` so `/` and `/api/health` remain reachable.
- **Cron Jobs (`vercel.json`):**
  - `GET /api/cron/carryover` (`0 0 * * *`) — authenticates with `CRON_SECRET`
  - `GET /api/cron/retry-feedback` (`0 6 * * *`) — authenticates with `CRON_SECRET`, retries deferred feedback emails up to 5 attempts

---

## 5. Verification & Post-Deploy Smoke Test

Run locally / in CI:
```bash
npm run lint
npm run check:env
npm run check:schema
npm test
npm run build
```

Run post-deploy smoke test against Preview or Production:
```bash
BASE_URL=https://rewind-os-smoky.vercel.app REQUIRE_SUPABASE_HEALTH=1 npm run smoke
```
Optional authenticated round-trip test (creates and immediately deletes 1 smoke task):
```bash
BASE_URL=https://rewind-os-smoky.vercel.app \
NEXT_PUBLIC_SUPABASE_URL=https://fkzdfbutscoolodaxihn.supabase.co \
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon_key> \
SMOKE_EMAIL=<test_email> \
SMOKE_PASSWORD=<test_password> \
npm run smoke
```

---

## 6. Monitoring & Rollback

- **Uptime & Logs:** Monitor `GET /api/health` (`{ ok: true, supabase: "ok" }`), Vercel Runtime Logs, and Supabase Logs / Security Advisor. Never log user task, review, or feedback message text.
- **App Rollback:** In Vercel Dashboard (`rewind-os` -> Deployments), click **Promote to Production** on the last healthy deployment.
- **Recent Deployment Fix (`main` -> `fix/signup-no-verify-and-deploy`):** Restored `TodayPage` habit props, `LazyFeedbackModal` `onNotify` callback, and `check-text-budget.mjs` button exceptions after PR #14 merge conflicts caused `tsc --noEmit` and Vercel builds to fail on commit `dbf9a885`.
- **Database Rollback:** All migrations (`0014`–`0019`) are additive; if reverting code, old deployments remain compatible with new nullable columns/tables. For `0019`, manual `DOWN` statements are documented at the bottom of [supabase/migrations/0019_feedback_email_delivery.sql](supabase/migrations/0019_feedback_email_delivery.sql).
