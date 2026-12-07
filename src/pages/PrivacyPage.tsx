import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { RoutePath } from '../types/rewind';

interface PrivacyPageProps {
  onNavigate: (route: RoutePath) => void;
}

export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 sm:p-8 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('/today')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary)] hover:underline min-h-[44px]"
        >
          <ArrowLeft size={15} />
          Back to Workspace
        </button>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-bold">REWIND Privacy Policy</h1>
            <p className="text-xs text-[var(--ink-muted)]">
              Aligned with India&apos;s Digital Personal Data Protection (DPDP) Act Principles
            </p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-[var(--ink-secondary)] leading-relaxed">
          <section className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">1. Purpose Limitation &amp; Data Minimization</h2>
            <p>
              REWIND collects only the tasks, habits, focus logs, and nightly reflections you
              explicitly enter to organize your schedule and calculate personal productivity metrics.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">2. Strict User Ownership (Row-Level Isolation)</h2>
            <p>
              In database deployments, PostgreSQL Row Level Security enforces that only your
              authenticated user ID can read or modify your records. No third-party ad networks or
              data brokers receive your tasks or reflections.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">3. Server-Side AI Processing</h2>
            <p>
              Natural-language task parsing and weekly coaching insights are invoked only when you
              explicitly trigger them, routed through server endpoints with daily rate limits and
              no browser-exposed API secrets.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">4. Right to Access, Export, and Erasure</h2>
            <p>
              From Settings, you can export your complete dataset as CSV, PDF, or JSON at any time,
              or permanently erase your account and all associated records with immediate effect.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
