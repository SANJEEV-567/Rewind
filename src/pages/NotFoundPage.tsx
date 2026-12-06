import { ArrowLeft, Compass } from 'lucide-react';
import { RoutePath } from '../types/rewind';

interface NotFoundPageProps {
  onNavigate: (route: RoutePath) => void;
}

export function NotFoundPage({ onNavigate }: NotFoundPageProps) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
          <Compass size={22} />
        </div>
        <h1 className="text-2xl font-bold">Page not found (404)</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          That route does not exist in REWIND. Jump back to your Today workspace or the home page.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('/today')}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-sm font-semibold min-h-[44px]"
          >
            Open Today
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] text-sm font-semibold text-[var(--ink-secondary)] min-h-[44px]"
          >
            <ArrowLeft size={15} />
            Home
          </button>
        </div>
      </div>
    </div>
  );
}
