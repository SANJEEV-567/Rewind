import { CloudUpload, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { LegacyLocalBundle } from '../lib/offlineQueue';

interface LocalMigrationModalProps {
  bundle: LegacyLocalBundle | null;
  email?: string;
  importing: boolean;
  onConfirmImport: () => void;
  onDiscard: () => void;
}

export function LocalMigrationModal({
  bundle,
  email,
  importing,
  onConfirmImport,
  onDiscard,
}: LocalMigrationModalProps) {
  const isOpen = Boolean(bundle);
  useEscapeKey(isOpen && !importing, onDiscard);
  useBodyScrollLock(isOpen);

  if (!bundle) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center bg-[#101828]/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-migration-title"
    >
      <div className="w-full sm:max-w-md bg-[var(--bg-surface)] rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-hairline)] shadow-2xl max-h-[90dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
              <CloudUpload size={20} />
            </div>
            <div>
              <h2 id="local-migration-title" className="text-base font-bold text-[var(--ink-primary)]">
                Import Browser Settings to Cloud?
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Found pre-account timer preferences on this device
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onDiscard}
            aria-label="Dismiss import prompt"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
          Would you like to merge your previous local Pomodoro preferences into{' '}
          <strong className="text-[var(--ink-primary)]">{email || 'your account'}</strong> so they
          follow you across devices? Importing clears the legacy browser copy afterwards so it never
          leaks into another account.
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={importing}
            onClick={onDiscard}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Discard Local Data
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={onConfirmImport}
            className="min-h-[44px] px-4 py-2 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-xs font-semibold"
          >
            {importing ? 'Importing...' : 'Import to My Account'}
          </button>
        </div>
      </div>
    </div>
  );
}
