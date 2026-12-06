# REWIND — Production Setup, Deployment & Student Beta Launch Guide

## 1. Environment Variables

Configure these variables in Vercel / hosting secrets and local `.env` (never commit `.env` or put server secrets under `VITE_*` / `NEXT_PUBLIC_*`):

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Client + Server | Supabase project URL (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Client + Server | Supabase public anon key (safe with RLS enabled) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Admin operations (`run_midnight_carryover` cron, account deletion) |
| `GEMINI_API_KEY` | Server only | Gemini AI key for `/api/ai/parse-tasks` and `/api/ai/weekly-insight` |
| `REWIND_SESSION_SECRET` | Server only | HMAC-SHA256 secret signing local/preview auth tokens (`>= 32` random bytes) |
| `CRON_SECRET` | Server only | Bearer token authenticating `POST /api/cron/carryover` |
| `RESEND_API_KEY` | Server only | Resend API key for transactional email weekly digest / confirmation |
| `VAPID_PUBLIC_KEY` | Client + Server | Web Push public key |
| `VAPID_PRIVATE_KEY` | Server only | Web Push private key |
| `SENTRY_DSN` | Server / Build | Error tracking DSN (strip task/review payloads in `beforeSend`) |
| `NEXT_PUBLIC_POSTHOG_KEY` | Optional Client | Privacy-safe funnel analytics (only initialized when `profile.analyticsConsent === true`) |
| `APP_URL` | Server | Canonical deployment URL |

> Bundle guard: `npm run build` automatically executes `scripts/check-bundle-secrets.mjs`, failing the build if `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, or `VAPID_PRIVATE_KEY` strings appear in `dist/assets/`.

---

## 2. Supabase Dev & Prod Database Setup

1. Create two separate Supabase projects: `rewind-dev` (staging) and `rewind-prod` (production).
2. Apply migrations in order via Supabase CLI or SQL Editor:
   - `supabase/migrations/0001_rewind_schema.sql`
   - `supabase/migrations/0002_rewind_rls_and_jobs.sql`
   - `supabase/migrations/0003_feedback_and_onboarding.sql`
3. Verify RLS is active on every user table (`profiles`, `tasks`, `habits`, `habit_logs`, `time_logs`, `reviews`, `weekly_reports`, `push_subscriptions`, `ai_usage`, `user_feedback`) and test with two non-admin users that User A cannot read/mutate User B rows.
4. Enable Email + Password authentication in **Authentication → Providers**, adding your production domain and `http://localhost:3000` to **Redirect URLs**.
5. Schedule nightly carry-over in Supabase `pg_cron` (or Vercel Cron hitting `POST /api/cron/carryover` with `Authorization: Bearer $CRON_SECRET`):
   ```sql
   select cron.schedule(
     'rewind-midnight-carryover',
     '5 * * * *',
     $$ select public.run_midnight_carryover(); $$
   );
   ```

---

## 3. Hosting, Backups, Rollback & Cost Guards

- **Deploy**: Build with `npm run build` (`vite build && node scripts/check-bundle-secrets.mjs`) and run `npm start` (`node server.ts`). Ensure `vercel.json` / reverse proxy routes `/api/*` to the Node server and SPA paths to `index.html`.
- **Backups**: Enable Supabase Daily Automated Backups (or Point-in-Time Recovery on Pro) + verify monthly restore drills into `rewind-dev`. Users also have self-serve JSON/CSV/PDF exports in `/settings`.
- **Rollback Plan**:
  1. Revert to previous deployment in hosting dashboard (1-click instant traffic shift).
  2. Never run destructive `DROP` migrations in prod; use additive migrations so the prior app version stays compatible.
  3. Toggle off AI features cleanly by clearing `GEMINI_API_KEY` (the backend degrades gracefully to HTTP 503 with a 1-click switch to Fast Entry).
- **Billing & Abuse Alerts**:
  - Per-user daily AI limit (`DAILY_AI_LIMIT = 30`) and response caching (`parseCache`, `insightCache`) cap LLM spend.
  - Per-user write rate limit (`60 writes/min`) + `64kb` JSON payload cap prevent flood abuse.
  - Configure Google Cloud / Gemini API budget alerts at 50%, 80%, and 100% monthly spend, plus Supabase database size & egress alerts at 75%.

---

## 4. Privacy-Safe Monitoring (Resend, Push, Sentry, PostHog)

- **Sentry**: Configure `beforeSend` to scrub `request.data` on `/api/tasks`, `/api/reviews`, and `/api/ai/*` so student notes, task titles, and reflection answers never leave the database.
- **PostHog**: Only fire `app_opened`, `task_completed`, `review_saved`, and `onboarding_completed` events when `profile.analyticsConsent === true`; never send `title`, `notes`, `wentWell`, `didnt`, or `fix`.
- **Monitoring SQL** (copy from `/admin` inside the app): tracks daily active students, 7-day retention, Q2 task ratio, and daily AI usage with zero PII.

---

## 5. Manual Launch Verification Checklist

- [ ] Desktop `1440px`, Laptop `1280px`, Tablet `820px`, Mobile `390px`: zero horizontal scroll, 44px+ buttons, dark/light contrast check.
- [ ] Cold incognito sign-up (Email + Password) -> 3-step onboarding -> Today shows Q1 (max 3), Q2 hero, Habits, Focus Timer.
- [ ] Quick Add (`N`) -> 2-toggle Q2 task -> Matrix drag/move -> Complete -> Undo toast works.
- [ ] Natural-language parse (`"gym at 6, finish report tomorrow"`) -> confirm preview -> saved to backend.
- [ ] Focus timer start/stop (`>= 1s`) -> persists to `time_logs` and updates `Today's focus total`.
- [ ] Night Review -> submit -> unfinished past-due tasks carry over cleanly without "failed" labels.
- [ ] Offline test: disconnect network -> add & complete task -> reconnect -> queue flushes cleanly with zero duplicates.
- [ ] Settings: export CSV (check formula neutralization), JSON, Print/PDF, Clear Sample Data, Delete Account (`DELETE /api/account`).

---

## 6. 10–20 Student Beta Launch Plan & Metrics Sheet

### Cohort & Rollout (14 Days)
1. **Recruit 15 students** (5 engineering/CS undergrads, 5 exam-prep/grad students, 5 working young professionals) across desktop, laptop, and iPad/mobile.
2. **Day 0 Kickoff (5-min setup)**: Share staging/prod URL, ask each tester to complete the 3-step onboarding, add 3 real tasks, and enable evening Night Review reminder (`21:30`).
3. **Day 3 Check-in**: Watch `/admin` aggregate metrics + in-app **Feedback** submissions for onboarding drop-off or mobile layout friction.
4. **Day 7 & Day 14 Review**: Measure D7 retention, Night Review completion, and Q2 task share; interview 5 testers for 10 minutes each.

### Beta Metrics Sheet (Targets)

| Metric | How to Measure | Day 7 Target | Day 14 Target |
| --- | --- | --- | --- |
| Activation Rate | % completing onboarding + >=3 tasks on Day 1 | >= 75% | >= 80% |
| Day-7 Retention | Active on Day 7 (`activeToday` / cohort size) | >= 45% | >= 40% |
| Night Review Habit | Reviews saved per active student-week | >= 3 / week | >= 4 / week |
| Q2 Focus Shift | % of created tasks placed in Q2 (Important, Not Urgent) | >= 35% | >= 45% |
| Quick Add Speed | Time from opening Quick Add to saved task | < 5 sec | < 5 sec |
| P0 / P1 Bugs | Blocker bugs reported via `/api/feedback` | 0 P0 bugs | 0 P0 / P1 |
