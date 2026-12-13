# REWIND Deployment & Operations Guide

## 1. Vercel Project Settings (`rewind-os`)

| Setting | Required Value |
| --- | --- |
| Framework Preset | Vite (or Other; controlled by `vercel.json`) |
| Root Directory | `.` (repository root) |
| Node.js Version | `22.x` (matches `package.json` `"engines"`) |
| Install Command | `npm ci` (do **not** set `NODE_ENV=production` at install/build time so Vite & TypeScript devDependencies install cleanly) |
| Build Command | `npm run verify` |
| Output Directory | `dist` |
| Cron Schedule | `/api/cron/carryover` daily at `00:00 UTC` (configured in `vercel.json`) |

## 2. Environment Variables (Names Only)

Never expose server secrets with `NEXT_PUBLIC_` or `VITE_` prefixes. Check updates against `.env.example` using `npm run env:check`.

### Public / Client-Safe (Production & Preview)
- `NEXT_PUBLIC_SUPABASE_URL` (or `VITE_SUPABASE_URL`)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `VITE_SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (or `VITE_TURNSTILE_SITE_KEY`, optional Cloudflare Turnstile)

### Server-Only Secrets (Production & Preview)
- `SUPABASE_URL` (fallback for server client)
- `SUPABASE_ANON_KEY` (fallback for server client)
- `SUPABASE_SERVICE_ROLE_KEY` (cron carryover & account deletion; never in browser code)
- `SESSION_SECRET` (random >= 32-byte HMAC secret so cookies persist across serverless cold starts)
- `CRON_SECRET` (authorizes `/api/cron/carryover` `Authorization: Bearer <secret>`)
- `GEMINI_API_KEY` (optional; AI features degrade gracefully when omitted)
- `TURNSTILE_SECRET_KEY` (optional Cloudflare Turnstile verification)

## 3. Supabase Database & Auth Checklist (Before Deploying)

Target production project ref: `fkzdfbutscoolodaxihn`

1. **Back up first** before applying schema changes.
2. **Apply migrations in order (`0001`..`0013`)** from `supabase/migrations/`:
   - `npm run migrations:check` verifies sequential numbering locally.
   - Verify all local files match `supabase_migrations.schema_migrations` in Supabase before shipping code referencing new columns/tables.
3. **Reload API Schema Cache** after any migration:
   ```sql
   NOTIFY pgrst, 'reload schema';
   ```
4. **Verify RLS & Security:**
   - Every table in `public` has RLS enabled and forced (`user_id = auth.uid()`).
   - In Supabase Dashboard > Authentication > Password settings, enable **Leaked Password Protection** (HaveIBeenPwned check).
   - Authentication > URL Configuration includes production domain, preview pattern (`https://*-*.vercel.app/**`), `http://localhost:3000/**`, `/auth/callback`, and `/reset-password`.

## 4. Pre-Deploy Checklist

1. Run `npm ci && npm run verify` locally (must pass with zero errors).
2. Confirm all env vars above exist in Vercel for both **Production** and **Preview**.
3. Push PR branch (`fix/deploy-health`), verify GitHub Actions CI passes, and test the **Vercel Preview URL** at `390px`, `820px`, and `1440px`.
4. Run post-deploy smoke test:
   ```bash
   node scripts/smoke-check.mjs https://<your-preview-or-prod-url>
   ```

## 5. Rollback Plan

1. **Application Code:** Open Vercel Dashboard > `rewind-os` > Deployments, select the last healthy production deployment, and click **Promote to Production** (zero-downtime instant rollback). Never force-push git history.
2. **Database:** Migrations are additive (`add column if not exists`, backward-compatible defaults). If `0012` must be reverted, restore from pre-migration backup or review `supabase/rollbacks/0012_task_repeats_and_edit.down.sql` before running on staging first.
