import { ArrowLeft, FileText } from 'lucide-react';
import { RoutePath } from '../types/rewind';

interface TermsPageProps {
  onNavigate: (route: RoutePath) => void;
}

export function TermsPage({ onNavigate }: TermsPageProps) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-10 px-4 sm:px-6">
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
            <FileText size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-bold">REWIND Terms of Use</h1>
            <p className="text-xs text-[var(--ink-muted)]">Plain-language terms for students &amp; young professionals</p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-[var(--ink-secondary)] leading-relaxed">
          <section className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">1. Your Data Belongs to You</h2>
            <p>
              You retain full ownership of all tasks, habit logs, focus records, and nightly reviews
              you enter into REWIND. We do not sell your information or train public models on it.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">2. Fair AI Usage &amp; Service Availability</h2>
            <p>
              Natural-language task parsing and weekly coaching insights are subject to daily
              per-user rate limits (30 calls/day) to keep REWIND fast and sustainable. Core manual
              task sorting, matrix drag-and-drop, habits, and timer work 100% without AI.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">3. Acceptable Use</h2>
            <p>
              Please do not attempt to bypass authentication, probe other accounts, or send
              automated spam through the API. Accounts violating rate or security limits may be
              suspended.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">4. Export &amp; Account Termination</h2>
            <p>
              You may export your dataset in CSV, JSON, or PDF format or permanently delete your
              account at any time from Settings. Support contact: support@rewindplanner.app.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
