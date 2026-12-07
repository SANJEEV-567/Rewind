# Changelog

## v0.3.0 — 2026-12-07

### Changed & Fixed
- **Full Mobile, Tablet & Desktop Responsiveness (`320px` to `1920px` + `200%` zoom)**:
  - **Foundation**: Added `viewport-fit=cover` (zoom preserved), `100dvh` sizing, `overflow-x: clip`, semantic z-index scale (`--z-content` through `--z-toast`), fluid `clamp()` typography tokens, safe-area inset padding, and `>= 16px` font size across all form inputs, selects, and textareas to prevent iOS Safari auto-zoom.
  - **Mobile & Tablet Navigation (`AppShell.tsx`)**: Replaced crowded phone header buttons with a crisp top bar (`Logo`, search bar, theme toggle, Quick Add) and upgraded the `< lg` bottom tab bar to **Today, Matrix, Focus, Review, More** (`>= 44x44px` tap targets) with an accessible scroll-locked **"More" bottom sheet** for Planner, Habits, Week, Insights, Goals, Settings, Help & FAQ, and Feedback.
  - **Cards, Charts & Modals**: Added `@container` (`@[420px]:flex-row`) + `line-clamp-2` + `break-words` to `TaskCard`, wrapped `TodayPage` quadrant filter tabs & hero header for `320px` screens, added `useBodyScrollLock` + `max-h-[90dvh]` safe-area bottom-sheet framing to all modals (`QuickAddModal`, `FeedbackModal`, `QuadrantExplainerModal`, `OnboardingModal`), made Recharts margins/axes compact on `/week`, and standardized interactive controls & `<Logo />` buttons to `>= 44x44px` touch targets.
  - **E2E Coverage**: Added `tests/responsive.spec.ts` covering 11 viewports (`320`–`1920`), all 19 routes, `200%` zoom + `20px` root font, long unspaced task titles, dark mode, bottom sheets, and zero horizontal overflow/overlap.

## v0.2.0 — 2026-12-07

### Added
- **Rewind Brand Identity**: Hand-written vector logomark (counter-clockwise circular rewind arrow + clock-hand check), light/dark/mono lockup SVGs in `/public/brand/`, unified `<Logo />` component across sidebar, top bar, landing, auth, onboarding, loading, empty states, 404/500, and offline indicator, plus generated `favicon.ico`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `og-image.png` (`1200x630`), and `brand/email-lockup.png`.
- **Adjustable Timestamp-Accurate Pomodoro Timer**:
  - `-`/`+` steppers (hold-to-repeat) and tap-to-type inputs for Focus (`5–120m`, step `5`), Short Break (`1–30m`, step `1`), Long Break (`5–60m`, step `1`), and Sessions Before Long Break (`2–8`, default `4`).
  - Quick presets (`Classic 25/5`, `Deep work 50/10`, `Short sprint 15/3`, automatic `Custom`).
  - Timestamp countdown (`endAtMs - Date.now()`), persisted active session across reloads/sleep, mid-session `-5m` / `+5m` adjustments (clamped `>= 1m` left), Skip Break, Finish & Log real elapsed minutes, live tab title (`"24:10 Rewind"`), SVG progress ring, optional auto-start breaks/focus, sound chime + volume, contextual Browser Notification alerts, and real-data duration suggestions.
  - Per-user Pomodoro settings saved cleanly in `public.profiles` (`0005_pomodoro_settings.sql`) with shared Zod validation.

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
