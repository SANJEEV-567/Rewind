import { ArrowLeft, FileText } from 'lucide-react';
import { RoutePath } from '../types/rewind';

interface TermsPageProps {
  onNavigate: (route: RoutePath) => void;
}

export function TermsPage({ onNavigate }: TermsPageProps) {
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
            <FileText size={20} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Terms</h1>
            <p className="text-xs text-[var(--ink-muted)]">Plain-language terms</p>
          </div>
        </div>

        <p className="text-sm font-medium text-[var(--ink-primary)] bg-[var(--bg-subtle)] p-4 rounded-xl border border-[var(--border-hairline)]">
          You own your data. Core planning works offline with zero AI required.
        </p>

        <div className="space-y-2.5 text-sm text-[var(--ink-secondary)] leading-relaxed">
          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>1. Data ownership</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              You retain full ownership of all tasks, habits, focus logs, and reviews you enter. We
              do not sell your information or train public models on it.
            </p>
          </details>

          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>2. Fair AI usage</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              AI task parsing and weekly coaching insights have daily per-user rate limits (30
              calls/day). Manual task capture, matrix, habits, and timer work 100% without AI.
            </p>
          </details>

          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>3. Acceptable use</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              Do not bypass auth, probe other accounts, or abuse API endpoints. Violating accounts
              may be suspended.
            </p>
          </details>

          <details className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer flex items-center justify-between">
              <span>4. Export &amp; termination</span>
              <span className="text-xs font-semibold text-[var(--brand-accent-ink)]">Learn more</span>
            </summary>
            <p className="text-xs mt-2">
              Export your dataset in CSV, JSON, or PDF or delete your account anytime from Settings.
              Contact: sanjeev.verma32917@gmail.com.
            </p>
          </details>
        </div>
      </div>
    </div>
  );
}
