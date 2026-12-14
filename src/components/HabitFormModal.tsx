import { useEffect, useState } from 'react';
import { Flame, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { Habit } from '../types/rewind';

interface HabitFormModalProps {
  isOpen: boolean;
  initialHabit: Habit | null;
  onClose: () => void;
  onSubmit: (name: string, targetPerDay: number) => void;
}

export function HabitFormModal({
  isOpen,
  initialHabit,
  onClose,
  onSubmit,
}: HabitFormModalProps) {
  const [name, setName] = useState('');
  const [target, setTarget] = useState(1);

  useEffect(() => {
    if (!isOpen) return;
    setName(initialHabit?.name ?? '');
    setTarget(initialHabit?.targetPerDay ?? 1);
  }, [isOpen, initialHabit]);

  useEscapeKey(isOpen, onClose);
  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    onSubmit(cleaned, Math.max(1, Math.min(20, Math.round(target) || 1)));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center bg-[#18191D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-modal-heading"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[var(--bg-surface)] rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-hairline)] shadow-2xl max-h-[90dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flame size={18} className="text-[var(--q3-accent)]" aria-hidden="true" />
            <h2 id="habit-modal-heading" className="text-lg font-bold text-[var(--ink-primary)]">
              {initialHabit ? 'Edit habit' : 'Add habit'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close habit modal"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="today-habit-name"
              className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5"
            >
              Name
            </label>
            <input
              id="today-habit-name"
              type="text"
              required
              autoFocus
              maxLength={140}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Read 15 pages"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="today-habit-target"
              className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5"
            >
              Daily target
            </label>
            <input
              id="today-habit-target"
              type="number"
              min={1}
              max={20}
              value={target}
              onChange={(e) => setTarget(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base tabular-nums text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--ink-muted)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="min-h-[44px] px-5 rounded-[12px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 text-[var(--brand-primary-ink)] text-sm font-semibold"
            >
              {initialHabit ? 'Save' : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
