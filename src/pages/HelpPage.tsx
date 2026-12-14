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
    q: 'Why max 3 Do Now tasks?',
    a: 'Fewer urgent items prevent overload while highlighting Schedule work.',
  },
  {
    q: 'How does auto Due soon work?',
    a: 'Tasks due within 48h mark Due soon automatically.',
  },
  {
    q: 'What if I take a rest day?',
    a: 'Rest days pause streaks cleanly; only two consecutive rest days reset.',
  },
  {
    q: 'What happens to unfinished tasks?',
    a: 'They roll forward gently at midnight labeled Moved tomorrow.',
  },
  {
    q: 'Does it work offline?',
    a: 'Yes. Edits queue locally in IndexedDB and sync on reconnect.',
  },
];

export function HelpPage({ onNavigate, onOpenFeedback }: HelpPageProps) {
  const [explainerOpen, setExplainerOpen] = useState(false);

  return (
    <div className="space-y-6">
      <section className="bento-panel p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Help</h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Guides, shortcuts, and answers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setExplainerOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--brand-accent-ink)] min-h-[44px]"
          >
            <HelpCircle size={15} aria-hidden="true" />
            Guide
          </button>
          <button
            type="button"
            onClick={onOpenFeedback}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
          >
            <MessageSquarePlus size={15} aria-hidden="true" />
            Feedback
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-8 bento-panel p-5 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">FAQ</h2>
          <div className="space-y-2.5">
            {FAQS.map((item) => (
              <details
                key={item.q}
                className="p-4 rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] group"
              >
                <summary className="text-sm font-bold text-[var(--ink-primary)] cursor-pointer list-none flex items-center justify-between gap-2 min-h-[32px]">
                  <span>{item.q}</span>
                  <span className="text-xs font-semibold text-[var(--brand-accent-ink)] shrink-0">
                    Learn more
                  </span>
                </summary>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed mt-2">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        <aside className="lg:col-span-4 bento-panel p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Shortcuts</h2>
          <ul className="text-xs text-[var(--ink-secondary)] space-y-2">
            <li><strong className="text-[var(--ink-primary)]">N</strong> — Add task</li>
            <li><strong className="text-[var(--ink-primary)]">/</strong> — Search</li>
            <li><strong className="text-[var(--ink-primary)]">1–4</strong> — Priority box</li>
            <li><strong className="text-[var(--ink-primary)]">Swipe</strong> — Complete task</li>
          </ul>

          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2 text-xs">
            <a
              href="mailto:sanjeev.verma32917@gmail.com"
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-accent-ink)] hover:underline min-h-[44px] break-all"
            >
              <Mail size={14} className="shrink-0" aria-hidden="true" />
              sanjeev.verma32917@gmail.com
            </a>
            <div className="flex flex-wrap gap-2 pt-1 text-[var(--ink-muted)]">
              <button type="button" onClick={() => onNavigate('/changelog')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
                Changelog
              </button>
              <button type="button" onClick={() => onNavigate('/privacy')} className="min-w-[44px] min-h-[44px] px-2 hover:underline">
                Privacy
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
