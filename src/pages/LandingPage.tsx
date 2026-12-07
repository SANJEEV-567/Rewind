import { useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  LayoutGrid,
  MoonStar,
  ShieldCheck,
  Target,
  Timer,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { RoutePath } from '../types/rewind';

interface LandingPageProps {
  isAuthenticated?: boolean;
  onNavigate: (route: RoutePath) => void;
}

const PAINS = [
  {
    title: 'Too many tasks',
    desc: 'Long unprioritized lists treat trivial pings like urgent deadlines. REWIND sorts everything into Q1–Q4 and caps Q1 to 3 focus items.',
  },
  {
    title: 'No reflection',
    desc: 'Days blur together without learning why estimates slipped. A 30-second Night Review and weekly report keep progress visible.',
  },
  {
    title: 'Guilt from overdue lists',
    desc: 'Red overdue counters make students quit apps altogether. Unfinished tasks carry forward as a "fresh start", and missed habit days never zero your streak.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '1',
    title: 'Capture in under 5 seconds',
    desc: 'Type a title and toggle Urgent? / Important?, or speak/paste a messy list for instant splitting.',
  },
  {
    step: '2',
    title: 'Protect one Q2 block daily',
    desc: 'Block deep study, project, or fitness time before deadlines turn urgent.',
  },
  {
    step: '3',
    title: 'Close with a 30-second review',
    desc: 'Log mood & energy, spot tomorrow’s Q2→Q1 risk, and roll unfinished items forward cleanly.',
  },
];

const FAQS = [
  {
    q: 'Why does REWIND cap Q1 tasks to 3 on Today?',
    a: 'Showing a wall of urgent tasks creates crisis paralysis. Limiting Q1 to 3 items keeps your day realistic while highlighting high-leverage Q2 work.',
  },
  {
    q: 'What happens if I miss a habit day or leave a task unfinished?',
    a: 'Tasks roll forward labeled "Fresh start" — never failed. Forgiving streaks pause on a single missed day and only reset after two consecutive misses.',
  },
  {
    q: 'Does REWIND work without AI or internet?',
    a: 'Yes. Manual Fast Entry, Matrix drag-and-drop, Planner, Focus Timer, Habits, and Night Review work 100% offline and with AI disabled.',
  },
];

export function LandingPage({ isAuthenticated = false, onNavigate }: LandingPageProps) {
  const [previewUrgent, setPreviewUrgent] = useState(false);
  const [previewImportant, setPreviewImportant] = useState(true);
  const activePreviewCode =
    previewUrgent && previewImportant
      ? 'Q1'
      : !previewUrgent && previewImportant
        ? 'Q2'
        : previewUrgent && !previewImportant
          ? 'Q3'
          : 'Q4';

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] overflow-x-clip">
      {/* Top Bar */}
      <header className="sticky top-0 z-[var(--z-header)] pt-[env(safe-area-inset-top,0px)] bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-hairline)]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <div className="hidden sm:inline-flex shrink-0">
            <Logo variant="lockup" size="md" isAuthenticated={isAuthenticated} onNavigate={onNavigate} />
          </div>
          <div className="inline-flex sm:hidden shrink-0">
            <Logo variant="mark" size="md" isAuthenticated={isAuthenticated} onNavigate={onNavigate} />
          </div>

          <nav className="hidden md:flex items-center gap-2 lg:gap-4 text-sm font-medium text-[var(--ink-secondary)]">
            <a href="#pains" className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap shrink-0">
              Why REWIND
            </a>
            <a href="#matrix-method" className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap shrink-0">
              4 Quadrants
            </a>
            <a href="#pricing" className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap shrink-0">
              Plans
            </a>
            <a href="#faq" className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap shrink-0">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap shrink-0"
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/signup')}
              className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap shrink-0"
            >
              Sign Up
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="md:hidden px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--ink-primary)] whitespace-nowrap shrink-0 min-h-[44px]"
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/today')}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-semibold whitespace-nowrap shrink-0 min-h-[44px]"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-16">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-sm font-semibold text-[var(--brand-primary)]">
              Built for students &amp; young professionals
            </p>
            <h1 className="text-[clamp(1.85rem,6vw,3rem)] font-extrabold tracking-tight text-[var(--ink-primary)] leading-[1.1] text-balance">
              Stop firefighting. Start planning.
            </h1>
            <p className="text-base sm:text-lg text-[var(--ink-secondary)] leading-relaxed max-w-xl">
              Turn an overwhelming to-do list into an Eisenhower matrix plan in 30 seconds a day.
              Protect Q2 deep work before deadlines become crises.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/today')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-semibold min-h-[48px]"
              >
                Start Today&apos;s Plan
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/welcome')}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] min-h-[48px]"
              >
                3-Step Guided Setup
              </button>
            </div>
            <p className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
              <ShieldCheck size={15} className="text-[var(--brand-primary)]" />
              Only you can see your data. Export or delete everything anytime.
            </p>
          </div>

          {/* Interactive 4-Quadrant Explainer */}
          <div
            id="matrix-method"
            className="lg:col-span-6 bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--ink-primary)]">
                Interactive 4-Quadrant Explainer
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewUrgent((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold min-h-[44px] ${
                    previewUrgent
                      ? 'bg-[var(--q1-bg)] border-[var(--q1-border)] text-[var(--q1-ink)]'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                  }`}
                >
                  Urgent: {previewUrgent ? 'Yes' : 'No'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewImportant((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold min-h-[44px] ${
                    previewImportant
                      ? 'bg-[var(--q2-bg)] border-[var(--q2-border)] text-[var(--q2-ink)]'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                  }`}
                >
                  Important: {previewImportant ? 'Yes' : 'No'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                className={`p-4 rounded-xl bg-[var(--q1-bg)] ${
                  activePreviewCode === 'Q1'
                    ? 'border-2 border-[var(--q1-accent)]'
                    : 'border border-[var(--q1-border)] opacity-85'
                }`}
              >
                <p className="text-xs font-bold text-[var(--q1-ink)]">Q1 · Do now</p>
                <p className="text-sm font-semibold text-[var(--ink-primary)] mt-1">
                  Submit DBMS assignment
                </p>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Urgent + Important (capped at 3 on Today)
                </p>
              </div>
              <div
                className={`p-4 rounded-xl bg-[var(--q2-bg)] ${
                  activePreviewCode === 'Q2'
                    ? 'border-2 border-[var(--brand-primary)]'
                    : 'border border-[var(--q2-border)] opacity-85'
                }`}
              >
                <p className="text-xs font-bold text-[var(--q2-ink)]">Q2 · Schedule (Core Focus)</p>
                <p className="text-sm font-semibold text-[var(--ink-primary)] mt-1">
                  Draft internship resume
                </p>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Important, not urgent — prevents panic
                </p>
              </div>
              <div
                className={`p-4 rounded-xl bg-[var(--q3-bg)] ${
                  activePreviewCode === 'Q3'
                    ? 'border-2 border-[var(--q3-accent)]'
                    : 'border border-[var(--q3-border)] opacity-85'
                }`}
              >
                <p className="text-xs font-bold text-[var(--q3-ink)]">Q3 · Minimize / Delegate</p>
                <p className="text-sm font-semibold text-[var(--ink-primary)] mt-1">
                  Reply to club logistics email
                </p>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Batch pings once a day or skip
                </p>
              </div>
              <div
                className={`p-4 rounded-xl bg-[var(--q4-bg)] ${
                  activePreviewCode === 'Q4'
                    ? 'border-2 border-[var(--q4-accent)]'
                    : 'border border-[var(--q4-border)] opacity-85'
                }`}
              >
                <p className="text-xs font-bold text-[var(--q4-ink)]">Q4 · Delete</p>
                <p className="text-sm font-semibold text-[var(--ink-primary)] mt-1">
                  Clean up desktop screenshots
                </p>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Drop low-impact busywork guilt-free
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* The 3 Pains It Solves */}
        <section id="pains" className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-[var(--ink-primary)]">
              Three student bottlenecks REWIND solves
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] mt-1">
              Built to stop burnout early — not add another complicated checklist.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PAINS.map((pain) => (
              <div
                key={pain.title}
                className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-2"
              >
                <h3 className="text-base font-bold text-[var(--ink-primary)]">{pain.title}</h3>
                <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{pain.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How It Works in 3 Steps */}
        <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 sm:p-8 space-y-6">
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">How it works in 3 steps</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="space-y-2">
                <span className="inline-flex w-8 h-8 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] text-sm font-bold items-center justify-center tabular-nums">
                  {item.step}
                </span>
                <h3 className="text-base font-bold text-[var(--ink-primary)]">{item.title}</h3>
                <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Feature Grid (only existing features) */}
        <section className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-[var(--ink-primary)]">
              Everything included — nothing bloated
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: LayoutGrid,
                title: 'Do Now Mode & 2×2 Matrix',
                desc: 'Caps Q1 to 3 items on Today, emphasizes Q2, and supports drag, touch, and list views.',
              },
              {
                icon: CalendarClock,
                title: 'Day Planner & Estimate Learning',
                desc: 'Assign tasks to time slots, detect overloaded days, and learn actual-vs-estimate ratios.',
              },
              {
                icon: Timer,
                title: 'Single-Task Focus Timer',
                desc: 'Link a Pomodoro to one task, log distraction taps, and review daily time by quadrant.',
              },
              {
                icon: Flame,
                title: 'Forgiving Streaks & Sleep Log',
                desc: 'Missing one day pauses instead of resetting. Track sleep alongside habits and real-data insights.',
              },
              {
                icon: MoonStar,
                title: '30-Second Night Review',
                desc: 'Log mood & energy (1–5), spot tomorrow’s Q2→Q1 risk, and carry tasks forward gently.',
              },
              {
                icon: Target,
                title: 'Non-Academic Goals & Privacy',
                desc: 'Protect fitness, skill, project, and hobby goals with Q2 links. Only you can see your data.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-2.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
                    <Icon size={20} />
                  </div>
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">{item.title}</h3>
                  <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Simple Free / Pro Placeholder */}
        <section id="pricing" className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--brand-primary)] p-6 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--brand-primary)]">
              Student Core · Free
            </span>
            <h3 className="text-xl font-bold text-[var(--ink-primary)]">Free Forever</h3>
            <p className="text-sm text-[var(--ink-secondary)]">
              Full Eisenhower matrix, Today Do-Now mode, Planner, Focus timer, Habits, Night Review,
              Goals, and CSV/PDF export.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/today')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold min-h-[44px]"
            >
              <CheckCircle2 size={15} />
              Start Free Now
            </button>
          </div>
          <div className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
              Pro · Upcoming
            </span>
            <h3 className="text-xl font-bold text-[var(--ink-primary)]">Pro Study Pack</h3>
            <p className="text-sm text-[var(--ink-secondary)]">
              Planned optional upgrades for calendar sync and expanded weekly AI coaching. Core
              planning always stays free.
            </p>
            <span className="inline-block text-xs font-semibold text-[var(--ink-muted)] px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
              All core tools currently unlocked
            </span>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="space-y-4">
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Frequently Asked Questions</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {FAQS.map((item) => (
              <div
                key={item.q}
                className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-2"
              >
                <h3 className="text-sm font-bold text-[var(--ink-primary)]">{item.q}</h3>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            <Logo variant="mono" size="sm" decorative />
            <span>Stop firefighting. Start planning. Only you can see your data.</span>
          </div>
          <div className="flex flex-wrap items-center gap-1 sm:gap-3">
            <button type="button" onClick={() => onNavigate('/privacy')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
              Privacy
            </button>
            <button type="button" onClick={() => onNavigate('/terms')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
              Terms
            </button>
            <a href="mailto:support@rewindplanner.app" className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center hover:underline">
              Contact
            </a>
            <button type="button" onClick={() => onNavigate('/help')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
              FAQ
            </button>
            <button type="button" onClick={() => onNavigate('/changelog')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
              Changelog
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
