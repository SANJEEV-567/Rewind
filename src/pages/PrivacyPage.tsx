import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { RoutePath } from '../types/rewind';

interface PrivacyPageProps {
  onNavigate: (route: RoutePath) => void;
}

export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto bento-panel p-6 sm:p-8 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('/today')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline min-h-[44px]"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back
        </button>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[14px] bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] flex items-center justify-center shrink-0">
            <ShieldCheck size={20} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Privacy</h1>
            <p className="text-xs text-[var(--ink-muted)]">
              DPDP Act aligned · Private by default
            </p>
          </div>
        </div>

        <p className="text-sm font-medium text-[var(--ink-primary)] bg-[var(--bg-subtle)] p-4 rounded-xl border border-[var(--border-hairline)]">
          Only you can see your tasks, habits, and reviews. Export or delete anytime.
        </p>

        <div className="space-y-2.5 text-sm text-[var(--ink-secondary)] leading-relaxed">
          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>1. Data minimization</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              REWIND collects only the tasks, habits, focus logs, and nightly reflections you
              explicitly enter to organize your schedule and calculate personal metrics.
            </p>
          </details>

          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>2. Strict row isolation</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              PostgreSQL Row Level Security enforces that only your authenticated user ID can read
              or modify your records. No third-party ad networks or brokers receive your data.
            </p>
          </details>

          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>3. Server-side AI</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              AI task parsing and weekly insights run only when triggered, routed through rate-limited
              server endpoints with zero browser-exposed secrets.
            </p>
          </details>

          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>4. Export &amp; erasure</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              From Settings, you can export your complete dataset as CSV, PDF, or JSON anytime, or
              permanently erase your account and all associated records.
            </p>
          </details>

          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>5. In-app feedback</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              Sending feedback includes your message, account email, current route, and browser
              device and viewport info solely so we can investigate bugs and reply.
            </p>
          </details>
        </div>
      </div>
    </div>
  );
}
