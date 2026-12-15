# REWIND — Stop firefighting. Start planning.

A responsive daily-life tracker and Eisenhower matrix task manager for students and young professionals.

## Architecture & Folder Structure

```
├── server.ts                          # Express + Vite server, security headers, rate-limited AI routes
├── supabase/
│   ├── migrations/0001_init.sql       # Postgres schema, indexes, RLS policies & midnight carry-over RPC
│   └── seed.sql                       # Realistic student seed data
├── public/
│   ├── manifest.json                  # PWA Web App Manifest
│   ├── sw.js                          # Offline-first service worker
│   └── icon.svg / pwa-*.png           # App & iOS touch icons
├── .github/workflows/ci.yml           # CI pipeline: typecheck, Vitest, production build
└── src/
    ├── index.css                      # CSS variables (light/dark tokens, Q1–Q4 tints)
    ├── types/rewind.ts                # Zod schemas & domain types
    ├── lib/
    │   ├── rewindLogic.ts             # Quadrant placement, 48h auto-urgency, carry-over, forgiving streaks, score
    │   ├── rewindLogic.test.ts        # Vitest unit test suite
    │   ├── sharedSchemas.ts           # Shared Zod schemas, password rules, and auth error normalizer
    │   ├── calendarExport.ts          # 1-click .ics calendar event export for Q2 blocks
    │   └── supabaseClient.ts          # Browser Supabase Auth PKCE client helper
    ├── data/rewindSeed.ts             # Initial student workspace seed
    ├── components/
    │   ├── AppShell.tsx               # Responsive sidebar/bottom-tab layout & keyboard shortcuts (N, /, 1-4)
    │   ├── QuickAddModal.tsx          # <5s Urgent/Important entry + Voice & AI parser with confirm step
    │   ├── TaskCard.tsx               # Reusable task row with swipe-to-complete, timer trigger & move menu
    │   ├── QuadrantCard.tsx           # Drag-and-drop Q1–Q4 quadrant container
    │   ├── ScoreRing.tsx              # Accessible SVG daily score ring (0–100)
    │   ├── HabitChip.tsx              # Forgiving-streak daily habit check-in chip
    │   ├── ReviewForm.tsx             # 30-second nightly reflection form
    │   ├── StatBar.tsx                # Accessible progress/quadrant distribution bar
    │   └── PomodoroTimer.tsx          # Task-linked focus session logger
    └── pages/
        ├── LandingPage.tsx            # / (Hero + interactive matrix preview)
        ├── LoginPage.tsx              # /login, /signup, /forgot-password, /reset-password, /auth/callback
        ├── TodayPage.tsx              # /today (Capped Q1, Q2 prompt, Pomodoro, nudges, habits)
        ├── MatrixPage.tsx             # /matrix (2x2 drag-and-drop Eisenhower grid)
        ├── ReviewPage.tsx             # /review (30-second night review + history)
        ├── WeekPage.tsx               # /week (Recharts weekly quadrant & mood analytics + AI insight)
        ├── HabitsPage.tsx             # /habits (7-day interactive heatmap + forgiving streaks)
        ├── SettingsPage.tsx           # /settings (Theme, CSV/PDF/JSON export, PWA, DPDP deletion)
        └── PrivacyPage.tsx            # /privacy (DPDP Act aligned privacy policy)
```

## Setup Instructions

1. Copy `.env.example` to `.env` and configure `GEMINI_API_KEY` (automatically injected in AI Studio Secrets).
2. Install dependencies and start the server:
   ```bash
   npm install
   npm run dev
   ```
3. Run typecheck and unit tests:
   ```bash
   npm run lint
   npm test
   ```

## Vercel + Supabase Deployment

1. **Supabase**:
   - Apply the migrations in `supabase/migrations/` (`0001_init.sql` through `0004_revoke_rpc_on_definer_functions.sql`).
   - Under **Authentication -> Providers**, enable **Email** (**Confirm email OFF** for immediate sign-up without email verification) and disable Google/Phone/Anonymous providers.
   - Under **Authentication -> Password settings**, enforce minimum `8+` characters and enable **Leaked password protection**.
   - Under **Authentication -> URL Configuration**, set Site URL and Redirect URLs (`/auth/callback`, `/reset-password`) for password recovery and optional email changes.
   - Schedule `select public.run_midnight_carryover();` via `pg_cron` at `00:05` daily.
2. **Vercel**:
   - Connect your GitHub repository to Vercel (`npm run build` / output `dist`).
   - Add `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, and `CRON_SECRET` in Vercel Environment Variables.

## Brand Usage & Timer Settings

### Rewind Brand Assets (`public/brand/`)
- **Files**: `logo-mark.svg`, `logo-lockup.svg`, `logo-lockup-dark.svg`, `logo-mono.svg`, `email-lockup.png` (for HTML auth email templates), plus `public/favicon.ico`, `public/icon.svg`, `public/apple-touch-icon.png`, `public/pwa-*.png`, and `public/og-image.png`.
- **Rules**: Always render via `<Logo variant="mark | lockup | mono" size="sm | md | lg" />`. Minimum mark size `16px`; minimum horizontal lockup width `96px`; maintain clear space around the mark. Interactive `<Logo />` links to `/today` when authenticated and `/` when signed out; decorative instances use `decorative` (`aria-hidden="true"`).

### Adjustable Pomodoro Timer
- **Defaults & Limits**: Focus `25m` (`5–120m`, step `5`), Short Break `5m` (`1–30m`, step `1`), Long Break `15m` (`5–60m`, step `1`), Sessions Before Long Break `4` (`2–8`).
- **Persistence & Accuracy**: Remaining time computes from timestamps (`endAtMs - now`), persists active/paused sessions across page reloads, logs actual elapsed time on early completion to `time_logs`, and syncs preferences to `public.profiles` (`0005_pomodoro_settings.sql`).

## Responsive Architecture & Patterns

- **Viewport & Foundation (`index.html`, `src/index.css`)**: `viewport-fit=cover` with pinch-zoom preserved; `box-sizing: border-box`; `overflow-x: clip` and `100dvh` framing; fluid `clamp()` heading helpers (`.fluid-h1`, `.fluid-h2`); safe-area utilities (`.pt-safe`, `.pb-safe`); and `>= 16px` (`text-base` + `< 1024px` CSS guard) on all non-checkbox/radio/range inputs, selects, and textareas to prevent iOS Safari auto-zoom.
- **Breakpoints & Navigation (`src/components/AppShell.tsx`)**:
  - **Mobile & Tablet (`< 1024px` / `< lg`)**: Sticky top header (`Logo`, full-flex search input, theme toggle, `+` / `Quick Add`) plus fixed bottom tab bar (**Today**, **Matrix**, **Focus**, **Review**, **More** with `>= 44x44px` tap targets and safe-area bottom inset). **More** opens an accessible scroll-locked bottom sheet containing `Planner`, `Habits`, `Week`, `Insights`, `Goals`, `Settings`, `Help & FAQ`, and `Feedback / Bug`.
  - **Laptop & Desktop (`>= 1024px` / `lg+`)**: Collapsible sticky left sidebar (`w-60` expanded / `w-20` icon-only collapsed) and `max-w-[1440px]` fluid content container (`px-3 sm:px-6 xl:px-8`).
- **Container Queries & Modals**: `TaskCard` uses `@container` (`@[420px]:flex-row`) so narrow matrix columns keep titles full-width above action icons. `QuickAddModal`, `FeedbackModal`, `QuadrantExplainerModal`, `OnboardingModal`, and the mobile **More** sheet share `useBodyScrollLock` + `useEscapeKey` (`max-h-[90dvh]`, rounded bottom sheets on phones, centered dialogs on `sm+`).
- **Z-Index Scale (`src/index.css`)**: `--z-content: 1`, `--z-dropdown: 20`, `--z-header: 30`, `--z-tabbar: 40`, `--z-modal: 50`, `--z-toast: 60`.

## Next Steps (Phases 2–4)

- **Phase 2 (Cloud Sync & Reminders)**: Connect `@supabase/supabase-js` Realtime listeners to sync `localStorage` offline mutations and trigger Web Push via VAPID + Resend email digests.
- **Phase 3 (Extended AI Coaching)**: Add personalized time-block suggestions from historical `time_logs` completion ratios.
- **Phase 4 (Growth)**: Add two-way `.ics`/CalDAV Q2 time-blocking, accountability partner check-ins, and Pro subscriptions.
