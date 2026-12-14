import { useEffect, useRef, useState } from 'react';
import { Check, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { Habit } from '../types/rewind';

interface HabitChipProps {
  habit: Habit;
  todayValue: number;
  streak: number;
  onIncrement: (habitId: string) => void;
  onResetToday?: (habitId: string) => void;
  onEdit?: (habit: Habit) => void;
  onDelete?: (habitId: string) => void;
}

export function HabitChip({
  habit,
  todayValue,
  streak,
  onIncrement,
  onResetToday,
  onEdit,
  onDelete,
}: HabitChipProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isMet = todayValue >= habit.targetPerDay;

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleToggle = () => {
    if (isMet && onResetToday) {
      onResetToday(habit.id);
    } else {
      onIncrement(habit.id);
    }
  };

  return (
    <div
      data-habit-id={habit.id}
      className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-[14px] border transition-colors ${
        isMet
          ? 'bg-[var(--success-bg)] border-[var(--mint-border)]'
          : 'bg-[var(--bg-subtle)]/75 border-[var(--border-hairline)] hover:bg-[var(--bg-surface)]'
      }`}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={isMet}
        aria-label={isMet ? `Uncheck ${habit.name}` : `Check ${habit.name}`}
        className="flex-1 min-w-0 min-h-[44px] px-1.5 flex items-center gap-2.5 text-left rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
      >
        <span
          aria-hidden="true"
          className={`w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0 transition-colors ${
            isMet
              ? 'bg-[var(--mint-bg)] text-[var(--mint-ink)] border border-[var(--mint-border)]'
              : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-transparent'
          }`}
        >
          <Check size={14} strokeWidth={2.8} />
        </span>

        <span className="min-w-0 flex-1 flex items-center gap-2">
          <span className="text-sm font-semibold text-[var(--ink-primary)] truncate">
            {habit.name}
          </span>
          {habit.targetPerDay > 1 && (
            <span className="text-xs font-medium text-[var(--ink-muted)] tabular-nums shrink-0">
              {todayValue}/{habit.targetPerDay}
            </span>
          )}
        </span>

        <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--q3-ink)] tabular-nums shrink-0">
          <span aria-hidden="true">🔥</span>
          <span aria-hidden="true">{streak}</span>
          <span className="sr-only">{streak}-day streak</span>
        </span>
      </button>

      {(onEdit || onDelete) && (
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!menuOpen && menuRef.current) {
                const rect = menuRef.current.getBoundingClientRect();
                setOpenUpward(window.innerHeight - rect.bottom < 190);
              }
              setMenuOpen((prev) => !prev);
            }}
            aria-label={`Habit actions for ${habit.name}`}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="min-w-[44px] min-h-[44px] rounded-[10px] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
          >
            <MoreVertical size={16} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label={`${habit.name} menu`}
              className={`absolute right-0 ${
                openUpward ? 'bottom-full mb-1' : 'top-full mt-1'
              } z-[var(--z-dropdown)] min-w-[132px] rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-lg p-1.5 space-y-0.5`}
            >
              {onEdit && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(habit);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-[10px] flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] text-left"
                >
                  <Pencil size={14} aria-hidden="true" />
                  Edit
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(habit.id);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-[10px] flex items-center gap-2 text-xs font-semibold text-[var(--q1-ink)] hover:bg-[var(--q1-bg)] text-left"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
