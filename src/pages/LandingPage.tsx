import { useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Flame,
  LayoutGrid,
  MoonStar,
  Plus,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { RoutePath } from '../types/rewind';

interface LandingPageProps {
  isAuthenticated?: boolean;
  onNavigate: (route: RoutePath) => void;
}

const FEATURES = [
  {
    icon: LayoutGrid,
    title: '4 priority boxes',
    desc: 'Max 3 Do Now tasks.',
  },
  {
    icon: Flame,
    title: 'Forgiving streaks',
    desc: 'Rest days pause, never reset.',
  },
  {
    icon: Timer,
    title: 'Focus & review',
    desc: 'Timer plus 30-second check-in.',
  },
];

const STEPS = [
  {
    step: '1',
    icon: Plus,
    title: 'Capture fast',
    desc: 'Toggle Due soon and Matters.',
  },
  {
    step: '2',
    icon: CalendarClock,
    title: 'Plan blocks',
    desc: 'Protect time for deep work.',
  },
  {
    step: '3',
    icon: MoonStar,
    title: 'Night review',
    desc: 'Move unfinished tasks tomorrow.',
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
      <header className="sticky top-2 sm:top-3 z-[var(--z-header)] pt-[env(safe-area-inset-top,0px)] px-3 sm:px-6">
        <div className="max-w-6xl mx-auto bento-panel px-3 sm:px-5 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <div className="hidden sm:inline-flex shrink-0">
            <Logo variant="lockup" size="md" isAuthenticated={isAuthenticated} onNavigate={onNavigate} />
          </div>
          <div className="inline-flex sm:hidden shrink-0">
            <Logo variant="mark" size="md" isAuthenticated={isAuthenticated} onNavigate={onNavigate} />
          </div>

          <nav className="hidden md:flex items-center gap-3 text-sm font-semibold text-[var(--ink-secondary)]">
            <a href="#features" className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap">
              Features
            </a>
            <a href="#steps" className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap">
              Steps
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="min-w-[44px] min-h-[44px] px-2 inline-flex items-center justify-center hover:text-[var(--ink-primary)] whitespace-nowrap"
            >
              Log in
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="md:hidden px-3 py-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--ink-primary)] whitespace-nowrap shrink-0 min-h-[44px]"
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/today')}
              className="px-4 sm:px-5 py-2 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold whitespace-nowrap shrink-0 min-h-[44px]"
            >
              Get started
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <h1 className="text-[clamp(1.9rem,6vw,3rem)] font-extrabold tracking-tight text-[var(--ink-primary)] leading-[1.1] text-balance">
              Stop firefighting. Start planning.
            </h1>
            <p className="text-base sm:text-lg text-[var(--ink-secondary)] leading-relaxed max-w-xl">
              Sort tasks fast, protect deep work, and close each night cleanly.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/today')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[48px]"
              >
                Get started
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
            <p className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
              <ShieldCheck size={15} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
              Only you see your data.
            </p>
          </div>

          {/* Interactive 4-Box Preview */}
          <div
            id="matrix-method"
            className="lg:col-span-6 bento-panel p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--ink-primary)]">
                Try priority boxes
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
                  Due soon: {previewUrgent ? 'Yes' : 'No'}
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
                  Matters: {previewImportant ? 'Yes' : 'No'}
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
                <p className="text-xs font-bold text-[var(--q1-ink)]">Do Now</p>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Q1 · Urgent + Important</p>
                <p className="text-sm font-semibold text-[var(--ink-primary)] mt-1">
                  Submit DBMS lab
                </p>
              </div>
              <div
                className={`p-4 rounded-xl bg-[var(--q2-bg)] ${
                  activePreviewCode === 'Q2'
                    ? 'border-2 border-[var(--brand-primary)]'
                    : 'border border-[var(--q2-border)] opacity-85'
                }`}
              >
                <p className="text-xs font-bold text-[var(--q2-ink)]">Schedule</p>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Q2 · Not Urgent + Important</p>
                <p className="text-sm font-semibold text-[var(--ink-primary)] mt-1">
                  Draft internship resume
                </p>
              </div>
              <div
                className={`p-4 rounded-xl bg-[var(--q3-bg)] ${
                  activePreviewCode === 'Q3'
                    ? 'border-2 border-[var(--q3-accent)]'
                    : 'border border-[var(--q3-border)] opacity-85'
                }`}
              >
                <p className="text-xs font-bold text-[var(--q3-ink)]">Delegate</p>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Q3 · Urgent + Not Important</p>
                <p className="text-sm font-semibold text-[var(--ink-primary)] mt-1">
                  Reply to club chat
                </p>
              </div>
              <div
                className={`p-4 rounded-xl bg-[var(--q4-bg)] ${
                  activePreviewCode === 'Q4'
                    ? 'border-2 border-[var(--q4-accent)]'
                    : 'border border-[var(--q4-border)] opacity-85'
                }`}
              >
                <p className="text-xs font-bold text-[var(--q4-ink)]">Eliminate</p>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Q4 · Not Urgent + Not Important</p>
                <p className="text-sm font-semibold text-[var(--ink-primary)] mt-1">
                  Sort old screenshots
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3 Short Feature Tiles */}
        <section id="features" className="space-y-4">
          <h2 className="text-xl font-bold text-[var(--ink-primary)]">Core features</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 space-y-2"
                >
                  <div className="w-10 h-10 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
                    <Icon size={20} aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">{item.title}</h3>
                  <p className="text-xs text-[var(--ink-secondary)]">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3 Icon Steps */}
        <section id="steps" className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 space-y-5">
          <h2 className="text-xl font-bold text-[var(--ink-primary)]">How it works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink-primary)]">{item.title}</h3>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            <Logo variant="mono" size="sm" decorative />
            <span>Made with ❤️ by Sanjeev.</span>
          </div>
          <div className="flex flex-wrap items-center gap-1 sm:gap-3">
            <button type="button" onClick={() => onNavigate('/privacy')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
              Privacy
            </button>
            <button type="button" onClick={() => onNavigate('/terms')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
              Terms
            </button>
            <button type="button" onClick={() => onNavigate('/help')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
              Help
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
