import { useState } from 'react';
import { CheckCircle2, MessageSquarePlus, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { submitFeedbackApi } from '../lib/apiClient';
import { RoutePath } from '../types/rewind';

interface FeedbackModalProps {
  isOpen: boolean;
  currentRoute: RoutePath;
  onClose: () => void;
}

export function FeedbackModal({ isOpen, currentRoute, onClose }: FeedbackModalProps) {
  const [category, setCategory] = useState<'bug' | 'feedback' | 'feature'>('feedback');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleClose = () => {
    setSubmitted(false);
    setErrorMsg('');
    onClose();
  };

  useEscapeKey(isOpen, handleClose);
  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 5) {
      setErrorMsg('Please write at least 5 characters so we can act on it.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await submitFeedbackApi({
        category,
        message: message.trim(),
        page: currentRoute,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
      });
      setSubmitted(true);
      setMessage('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to send feedback right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center bg-[#18191D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-heading"
    >
      <div className="w-full sm:max-w-md bg-[var(--bg-surface)] rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-hairline)] shadow-2xl max-h-[90dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MessageSquarePlus size={18} className="text-[var(--brand-primary)]" />
            <h2 id="feedback-heading" className="text-lg font-bold text-[var(--ink-primary)]">
              Feedback &amp; Bug Report
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close feedback modal"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X size={18} />
          </button>
        </div>

        {submitted ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 size={32} className="mx-auto text-[var(--success-ink)]" />
            <p className="text-sm font-bold text-[var(--ink-primary)]">Thanks for helping improve REWIND</p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Your report was recorded for review. No private task or journal text was attached.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                onClose();
              }}
              className="px-5 py-2.5 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'bug', label: 'Bug Report' },
                  { id: 'feedback', label: 'Feedback' },
                  { id: 'feature', label: 'Feature Idea' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`py-2 rounded-xl border text-xs font-semibold min-h-[44px] ${
                    category === item.id
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="feedback-message" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                What happened or what should we fix?
              </label>
              <textarea
                id="feedback-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us the steps or suggestion (avoid pasting private notes)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>

            {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[44px]"
            >
              {submitting ? 'Sending...' : 'Submit Report'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
