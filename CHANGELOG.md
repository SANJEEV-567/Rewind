# Changelog

## v0.1.0 — 2026-12-07

### Added
- Completed core student planning pages: Day Planner (`/plan`) with time slots and estimate-vs-actual learning, single-task Focus Timer (`/focus`) with distraction counter, real-data Insights (`/insights`), Non-Academic Goals (`/goals`), and `/welcome` onboarding route.
- Added persistent Global Quick-Add Bar with voice input, offline/AI-off local splitting, and confirm preview.
- Upgraded `/today` (Do Now mode, Top-3 priority picker, overload warning, score explanation, fresh-start carry-over labels, dismissible smart nudges), `/matrix` (list/grid toggle, weekly matrix strip), `/habits` (sleep logger), `/review` (1–5 energy, Q2→Q1 risk check, carry-over preview), `/week` (wins-first layout, streaks, goals progress), and `/settings` (timezone selector, quiet hours, install-as-app help).

### Fixed
- Resolved `esbuild` peer dependency conflict (`^0.28.0`) and added `react-is` (`^19.0.0`) + Vite `optimizeDeps` pre-bundling so `/week` and `npm run build` succeed cleanly.
- Fixed `npm start` to run `tsx server.ts` and lazily import Vite only in non-production mode.
- Fixed local-timezone date matching in weekly report calculations, Pomodoro timer state-updater side effects, Escape-key modal closing, and error handling on workspace mutations.

### Environment Variables
- See `.env.example` (added `SESSION_SECRET` alongside `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `APP_URL`).

### Database Migrations (`supabase/migrations/`)
- `0001_init.sql` — Initial schema, indexes, RLS policies, and `run_midnight_carryover()`.
- `0002_complete_schema.sql` — `updated_at` triggers, `push_subscriptions`, `ai_usage`, and RLS policies.
- `0003_feedback_and_onboarding.sql` — Onboarding columns on `profiles` and `feedback` table with RLS.
