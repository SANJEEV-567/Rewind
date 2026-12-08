import { useState } from 'react';
import { X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { computeQuadrant, QUADRANT_META } from '../lib/rewindLogic';
import { Quadrant } from '../types/rewind';

interface QuadrantExplainerProps {
  isOpen: boolean;
  onClose: () => void;
  onAddToQuadrant?: (quadrant: Quadrant) => void;
}

const EXAMPLES: Record<Quadrant, string> = {
  Q1: 'Submit DBMS assignment due tonight or fix a broken build before class.',
  Q2: 'Draft internship resume, study ahead, workout, or outline seminar slides.',
  Q3: 'Reply to routine club logistics pings or schedule a group meet time.',
  Q4: 'Reorganize desktop screenshots or endlessly tweak font themes.',
};

export function QuadrantExplainerModal({
  isOpen,
  onClose,
  onAddToQuadrant,
}: QuadrantExplainerProps) {
  const [urgent, setUrgent] = useState(false);
  const [important, setImportant] = useState(true);

  useEscapeKey(isOpen, onClose);
  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const activeQ = computeQuadrant(urgent, important);
  const meta = QUADRANT_META[activeQ];

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center bg-[#18191D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quadrant-explainer-heading"
    >
      <div className="w-full sm:max-w-xl bg-[var(--bg-surface)] rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-hairline)] shadow-2xl max-h-[90dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="quadrant-explainer-heading" className="text-lg font-bold text-[var(--ink-primary)]">
              How REWIND&apos;s 4 Quadrants Work
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Toggle Urgent and Important to test where any task lands automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quadrant guide"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Interactive Toggle Tester */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={urgent}
            onClick={() => setUrgent((p) => !p)}
            className={`p-3.5 rounded-xl border text-left transition-all min-h-[60px] ${
              urgent
                ? 'bg-[var(--q1-bg)] border-[var(--q1-border)] text-[var(--q1-ink)]'
                : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
            }`}
          >
            <div className="flex items-center justify-between text-sm font-bold">
              <span>Urgent?</span>
              <span>{urgent ? 'Yes' : 'No'}</span>
            </div>
            <p className="text-[11px] mt-1 opacity-80">Due within 48h or immediate</p>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={important}
            onClick={() => setImportant((p) => !p)}
            className={`p-3.5 rounded-xl border text-left transition-all min-h-[60px] ${
              important
                ? 'bg-[var(--q2-bg)] border-[var(--q2-border)] text-[var(--q2-ink)]'
                : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
            }`}
          >
            <div className="flex items-center justify-between text-sm font-bold">
              <span>Important?</span>
              <span>{important ? 'Yes' : 'No'}</span>
            </div>
            <p className="text-[11px] mt-1 opacity-80">Moves grades, career, or health</p>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--ink-primary)]">
              Result: {meta.code} · {meta.label}
            </span>
            <span className="text-xs font-semibold text-[var(--brand-primary)]">{meta.action}</span>
          </div>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{EXAMPLES[activeQ]}</p>
        </div>

        {/* All 4 clickable quadrant cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[]).map((q) => {
            const qMeta = QUADRANT_META[q];
            const selected = activeQ === q;
            return (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setUrgent(qMeta.urgent);
                  setImportant(qMeta.important);
                }}
                className={`p-3 rounded-xl border text-left transition-all min-h-[44px] ${
                  selected
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/60'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <p className="text-xs font-bold text-[var(--ink-primary)]">
                  {q} · {qMeta.label}
                </p>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">{qMeta.description}</p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {onAddToQuadrant && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddToQuadrant(activeQ);
              }}
              className="px-4 py-2.5 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
            >
              Add a {activeQ} Task
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] min-h-[44px]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
