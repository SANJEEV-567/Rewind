import { Sparkles } from 'lucide-react';
import { RoutePath } from '../types/rewind';

interface ChangelogPageProps {
  onNavigate: (route: RoutePath) => void;
}

const RELEASES = [
  {
    version: 'v1.2.0',
    date: 'December 2026',
    title: 'Guided Onboarding, Offline Sync Queue & Full Portability',
    items: [
      'Added 3-step first-time setup with goal selection, Night Review reminder time, and optional initial priorities.',
      'Added IndexedDB offline mutation queue with conflict-free reconnect sync and Supabase Realtime updates.',
      'Added interactive 4-quadrant explainer, printable PDF summary export, and DPDP Privacy & Terms pages.',
    ],
  },
  {
    version: 'v1.1.0',
    date: 'November 2026',
    title: 'Server-Side AI Parsing & Weekly Coaching Insights',
    items: [
      'Added natural-language task capture and voice input with preview confirmation before saving.',
      'Added server-cached weekly Q2 coaching insights backed by per-user daily quotas.',
    ],
  },
  {
    version: 'v1.0.0',
    date: 'October 2026',
    title: 'Initial REWIND Release',
    items: [
      'Eisenhower Matrix (Q1–Q4) with 48-hour auto-urgency and midnight carry-over.',
      'Forgiving habit streaks, Pomodoro task focus timer, and 30-second Night Review.',
    ],
  },
];

export function ChangelogPage({ onNavigate }: ChangelogPageProps) {
  return (
    <div className="space-y-6">
      <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Changelog</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Recent improvements across reliability, privacy, and student planning workflows.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/today')}
          className="px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold min-h-[44px]"
        >
          Back to Today
        </button>
      </section>

      <div className="space-y-4">
        {RELEASES.map((rel) => (
          <article
            key={rel.version}
            className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-primary)]">
                <Sparkles size={14} />
                {rel.version} · {rel.title}
              </span>
              <span className="text-xs text-[var(--ink-muted)]">{rel.date}</span>
            </div>
            <ul className="list-disc pl-5 text-sm text-[var(--ink-secondary)] space-y-1.5">
              {rel.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
