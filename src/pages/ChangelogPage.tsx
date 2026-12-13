import { Sparkles } from 'lucide-react';
import { RoutePath } from '../types/rewind';

interface ChangelogPageProps {
  onNavigate: (route: RoutePath) => void;
}

const RELEASES = [
  {
    version: 'v1.2.0',
    date: 'Dec 2026',
    title: 'Setup & offline sync',
    items: [
      '3-step setup with goal focus and clean start.',
      'Offline IndexedDB queue and instant cloud sync.',
      'PDF export, privacy policy, and terms pages.',
    ],
  },
  {
    version: 'v1.1.0',
    date: 'Nov 2026',
    title: 'AI capture & insights',
    items: [
      'Voice and natural-language task splitting.',
      'Server-cached weekly planning insights.',
    ],
  },
  {
    version: 'v1.0.0',
    date: 'Oct 2026',
    title: 'Initial release',
    items: [
      '4 priority boxes with auto Due soon and midnight carry-over.',
      'Forgiving streaks, Pomodoro timer, and Night Review.',
    ],
  },
];

export function ChangelogPage({ onNavigate }: ChangelogPageProps) {
  return (
    <div className="space-y-5">
      <section className="bento-panel p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Changelog</h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Recent product updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/today')}
          className="px-4 py-2.5 rounded-full border border-[var(--border-hairline)] text-xs font-semibold min-h-[44px]"
        >
          Today
        </button>
      </section>

      <div className="space-y-4">
        {RELEASES.map((rel) => (
          <article
            key={rel.version}
            className="bento-panel p-5 sm:p-6 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] text-xs font-bold">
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
