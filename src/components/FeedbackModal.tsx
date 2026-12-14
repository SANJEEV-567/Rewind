import { useEffect, useRef, useState } from 'react';
import { MessageSquarePlus, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ApiError, submitFeedbackApi } from '../lib/apiClient';
import { RoutePath } from '../types/rewind';

interface FeedbackModalProps {
  isOpen: boolean;
  currentRoute: RoutePath;
  onClose: () => void;
  onNotify?: (message: string, tone: 'success' | 'error') => void;
}

const MAX_FEEDBACK_CHARS = 2000;
const MIN_FEEDBACK_CHARS = 5;

export function FeedbackModal({ isOpen, currentRoute, onClose, onNotify }: FeedbackModalProps) {
  const [category, setCategory] = useState<'bug' | 'feedback' | 'feature'>('feedback');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const submittingRef = useRef(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const detailsRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current =
        typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      window.setTimeout(() => detailsRef.current?.focus(), 40);
    }
  }, [isOpen]);

  const restoreFocusAndClose = () => {
    setErrorMsg('');
    onClose();
    const target = previousFocusRef.current;
    if (target && typeof target.focus === 'function') {
      window.requestAnimationFrame(() => target.focus());
    }
  };

  useEscapeKey(isOpen, restoreFocusAndClose);
  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const trimmedLength = message.trim().length;
  const showCharCounter = trimmedLength >= 1500 || message.length >= 1600;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || submitting) return;

    const clean = message.trim();
    if (clean.length < MIN_FEEDBACK_CHARS || clean.length > MAX_FEEDBACK_CHARS) {
      setErrorMsg('Write 5 to 2000 characters.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await submitFeedbackApi({
        category,
        message: clean,
        page: currentRoute,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        ...(website ? { website } : {}),
      });
      setCategory('feedback');
      setMessage('');
      setWebsite('');
      restoreFocusAndClose();
      if (res.delivered === false) {
        onNotify?.("Couldn't send. Saved, we'll retry.", 'error');
      } else {
        onNotify?.('Thanks! Sent.', 'success');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setErrorMsg('Too many submissions. Try again later.');
      } else if (err instanceof ApiError && err.status === 400) {
        setErrorMsg('Write 5 to 2000 characters.');
      } else {
        setErrorMsg('Could not send right now. Try again.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center bg-[#18191D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-heading"
      onClick={restoreFocusAndClose}
    >
      <div
        className="w-full sm:max-w-md bg-[var(--bg-surface)] rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-hairline)] shadow-2xl max-h-[90dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MessageSquarePlus size={18} className="text-[var(--brand-primary)]" aria-hidden="true" />
            <h2 id="feedback-heading" className="text-lg font-bold text-[var(--ink-primary)]">
              Send feedback
            </h2>
          </div>
          <button
            type="button"
            onClick={restoreFocusAndClose}
            title="Close"
            aria-label="Close feedback modal"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Hidden honeypot field */}
          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />

          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Feedback type">
            {(
              [
                { id: 'bug', label: 'Bug' },
                { id: 'feedback', label: 'Feedback' },
                { id: 'feature', label: 'Idea' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={category === item.id}
                onClick={() => setCategory(item.id)}
                className={`py-2 rounded-xl border text-xs font-semibold min-h-[44px] transition-colors ${
                  category === item.id
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label htmlFor="feedback-message" className="block text-xs font-semibold text-[var(--ink-secondary)]">
                Details
              </label>
              {showCharCounter && (
                <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                  {trimmedLength}/{MAX_FEEDBACK_CHARS}
                </span>
              )}
            </div>
            <textarea
              ref={detailsRef}
              id="feedback-message"
              rows={4}
              maxLength={MAX_FEEDBACK_CHARS}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Write steps or ideas..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-[var(--q1-ink)]">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[44px]"
          >
            {submitting ? 'Sending...' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  );
}
