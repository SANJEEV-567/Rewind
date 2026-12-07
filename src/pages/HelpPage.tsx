import { useState } from 'react';
import { HelpCircle, Mail, MessageSquarePlus } from 'lucide-react';
import { QuadrantExplainerModal } from '../components/QuadrantExplainerModal';
import { RoutePath } from '../types/rewind';

interface HelpPageProps {
  onNavigate: (route: RoutePath) => void;
  onOpenFeedback: () => void;
}

const FAQS = [
  {
    q: 'Why does Today only show 3 Q1 tasks by default?',
    a: 'Showing 10 urgent tasks creates crisis paralysis. REWIND caps Q1 at 3 items by default (expandable anytime) while keeping your Q2 scheduled work front and center.',
  },
  {
    q: 'How does 48-hour auto-urgency work?',
    a: 'Any active task with a due timestamp within 48 hours automatically becomes Urgent so deadlines do not surprise you the night before.',
  },
  {
    q: 'Do missed days reset my habit streak to zero?',
    a: 'No. REWIND uses forgiving streaks: missing one busy day leaves your streak intact. Only two consecutive missed days break a streak.',
  },
  {
    q: 'What happens to unfinished tasks at midnight?',
    a: 'Unfinished past-due tasks automatically roll forward into today labeled "Carried over" — never "failed". Completing your Night Review also carries them cleanly.',
  },
  {
    q: 'Does REWIND work offline or without AI?',
    a: 'Yes. Offline edits queue safely in IndexedDB and sync on reconnect without duplicates. Fast Entry (title + Urgent/Important toggles) works completely offline and with AI turned off.',
  },
];

export function HelpPage({ onNavigate, onOpenFeedback }: HelpPageProps) {
  const [explainerOpen, setExplainerOpen] = useState(false);

  return (
    <div className="space-y-6">
      <section className="bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Help &amp; FAQ</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Learn the Eisenhower workflow, keyboard shortcuts, and offline sync behavior.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setExplainerOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--brand-primary)] min-h-[44px]"
          >
            <HelpCircle size={15} />
            Interactive Quadrant Guide
          </button>
          <button
            type="button"
            onClick={onOpenFeedback}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold min-h-[44px]"
          >
            <MessageSquarePlus size={15} />
            Report Bug / Feedback
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Frequently Asked Questions</h2>
          <div className="space-y-3">
            {FAQS.map((item) => (
              <div
                key={item.q}
                className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-1.5"
              >
                <h3 className="text-sm font-bold text-[var(--ink-primary)]">{item.q}</h3>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>

        <aside className="lg:col-span-4 bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Shortcuts &amp; Support</h2>
          <ul className="text-xs text-[var(--ink-secondary)] space-y-2">
            <li><strong className="text-[var(--ink-primary)]">N</strong> — Open Quick Add anywhere</li>
            <li><strong className="text-[var(--ink-primary)]">/</strong> — Focus task search</li>
            <li><strong className="text-[var(--ink-primary)]">1–4</strong> — Jump to Matrix Q1–Q4</li>
            <li><strong className="text-[var(--ink-primary)]">Swipe right</strong> — Complete task on touch</li>
          </ul>

          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2 text-xs">
            <a
              href="mailto:support@rewindplanner.app"
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-primary)] hover:underline min-h-[44px]"
            >
              <Mail size={14} />
              support@rewindplanner.app
            </a>
            <div className="flex flex-wrap gap-2 pt-1 text-[var(--ink-muted)]">
              <button type="button" onClick={() => onNavigate('/changelog')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
                Changelog
              </button>
              <button type="button" onClick={() => onNavigate('/privacy')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
                Privacy Policy
              </button>
              <button type="button" onClick={() => onNavigate('/terms')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
                Terms
              </button>
            </div>
          </div>
        </aside>
      </div>

      <QuadrantExplainerModal isOpen={explainerOpen} onClose={() => setExplainerOpen(false)} />
    </div>
  );
}
