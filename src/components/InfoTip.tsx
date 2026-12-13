import { useEffect, useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';

interface InfoTipProps {
  label: string;
  content?: string;
  text?: string;
  align?: 'left' | 'right';
}

export function InfoTip({ label, content, text, align = 'right' }: InfoTipProps) {
  const tipContent = content ?? text ?? '';
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex items-center shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={label}
        aria-expanded={open}
        aria-controls={tipId}
        title={label}
        className="min-w-[44px] min-h-[44px] -m-1.5 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
      >
        <Info size={16} strokeWidth={2} aria-hidden="true" />
      </button>

      {open && (
        <div
          id={tipId}
          role="note"
          className={`absolute top-10 z-[var(--z-dropdown)] w-56 sm:w-64 max-w-[calc(100vw-2rem)] p-3 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-lg text-xs text-[var(--ink-secondary)] leading-relaxed ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {tipContent}
        </div>
      )}
    </div>
  );
}
