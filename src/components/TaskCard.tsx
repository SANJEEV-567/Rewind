import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarPlus,
  Check,
  Clock,
  Pencil,
  Play,
  Repeat,
  RotateCcw,
  SkipForward,
  Star,
  Trash2,
} from 'lucide-react';
import { downloadTaskIcs } from '../lib/calendarExport';
import { formatRepeatSummary, QUADRANT_META } from '../lib/rewindLogic';
import { Quadrant, Task, TaskRepeat } from '../types/rewind';

interface TaskCardProps {
  task: Task;
  repeatRule?: TaskRepeat | null;
  activeTimerTaskId?: string | null;
  isTop3?: boolean;
  onToggleTop3?: (taskId: string) => void;
  onToggleDone: (taskId: string) => void;
  onMoveQuadrant: (taskId: string, quadrant: Quadrant) => void;
  onDelete: (taskId: string) => void;
  onEditTask?: (task: Task) => void;
  onSkipToday?: (taskId: string) => void;
  onStartFocus?: (task: Task) => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent, taskId: string) => void;
}

const QUADRANT_BADGE_STYLE: Record<Quadrant, string> = {
  Q1: 'bg-[var(--q1-bg)] text-[var(--q1-ink)] border-[var(--q1-border)]',
  Q2: 'bg-[var(--q2-bg)] text-[var(--q2-ink)] border-[var(--q2-border)]',
  Q3: 'bg-[var(--q3-bg)] text-[var(--q3-ink)] border-[var(--q3-border)]',
  Q4: 'bg-[var(--q4-bg)] text-[var(--q4-ink)] border-[var(--q4-border)]',
};

export function TaskCard({
  task,
  repeatRule,
  activeTimerTaskId,
  isTop3 = false,
  onToggleTop3,
  onToggleDone,
  onMoveQuadrant,
  onDelete,
  onEditTask,
  onSkipToday,
  onStartFocus,
  draggable = false,
  onDragStart,
}: TaskCardProps) {
  const [showMoveMenu, setShowMoveMenu] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const moveMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showMoveMenu) return;
    const onMouseDown = (e: MouseEvent) => {
      if (moveMenuRef.current && !moveMenuRef.current.contains(e.target as Node)) {
        setShowMoveMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMoveMenu(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showMoveMenu]);

  const isDone = task.status === 'done';
  const isCarried = task.status === 'carried';
  const isFocusing = activeTimerTaskId === task.id;
  const repeatSummary = task.repeatId
    ? repeatRule
      ? formatRepeatSummary(repeatRule.frequency, repeatRule.daysOfWeek, repeatRule.endDate, repeatRule.paused)
      : 'Repeats daily'
    : null;
  const repeatAria = task.repeatId
    ? repeatRule?.frequency === 'weekdays'
      ? 'Repeats weekdays'
      : repeatRule?.frequency === 'custom'
        ? `Repeats ${repeatSummary}`
        : 'Repeats daily'
    : undefined;

  const formatDue = (iso: string | null) => {
    if (!iso) return 'No date';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Scheduled';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  // Tablet/Mobile swipe-right to complete gesture
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX;
    if (deltaX > 72) {
      onToggleDone(task.id);
    }
    setTouchStartX(null);
  };

  return (
    <article
      data-task-id={task.id}
      draggable={draggable}
      onDragStart={(e) => onDragStart?.(e, task.id)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`@container group relative rounded-[18px] border p-3.5 transition-all ${
        isFocusing
          ? 'border-[var(--brand-accent-ink)] bg-[var(--brand-primary-soft)]/50'
          : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 hover:bg-[var(--bg-surface)] hover:border-[var(--ink-muted)]/35'
      }`}
    >
      <div className="flex flex-col @[420px]:flex-row @[420px]:items-start gap-2.5 @[420px]:gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {/* Completion Checkbox (>= 44px touch target) */}
          <button
            type="button"
            onClick={() => onToggleDone(task.id)}
            aria-label={isDone ? `Mark "${task.title}" as to-do` : `Complete "${task.title}"`}
            aria-pressed={isDone}
            className="min-w-[44px] min-h-[44px] -m-2 flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] shrink-0"
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                isDone
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                  : 'border-2 border-[var(--ink-muted)]/45 bg-[var(--bg-surface)] group-hover:border-[var(--brand-primary)]'
              }`}
            >
              {isDone && <Check size={14} strokeWidth={3} />}
            </span>
          </button>

          {/* Task Content (click/tap opens Edit modal) */}
          <div
            onClick={() => onEditTask?.(task)}
            className={`min-w-0 flex-1 ${onEditTask ? 'cursor-pointer' : ''}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={`text-[15px] font-semibold leading-snug line-clamp-2 break-words ${
                  isDone
                    ? 'line-through text-[var(--ink-muted)]'
                    : 'text-[var(--ink-primary)]'
                }`}
              >
                {task.title}
              </h3>
            </div>

            {task.notes && (
              <p className="text-xs text-[var(--ink-secondary)] mt-1 line-clamp-2 break-words">{task.notes}</p>
            )}

            {/* Clean Metadata Row (helper <= 3 words) */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 mt-2 text-xs text-[var(--ink-muted)] tabular-nums">
              <span
                title={`${task.quadrant} · ${QUADRANT_META[task.quadrant].subtitle}`}
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${QUADRANT_BADGE_STYLE[task.quadrant]}`}
              >
                {QUADRANT_META[task.quadrant].label}
              </span>

              <span className="inline-flex items-center gap-1">
                <Clock size={12} aria-hidden="true" />
                {task.estimateMin}m
              </span>

              {repeatAria && (
                <span
                  aria-label={repeatAria}
                  title={repeatSummary ?? 'Repeats'}
                  className="inline-flex items-center gap-1 text-[var(--brand-accent-ink)] font-semibold"
                >
                  <Repeat size={12} aria-hidden="true" />
                  <span className="sr-only">{repeatAria}</span>
                  {repeatRule?.paused && <span className="text-[11px]">Paused</span>}
                </span>
              )}

              {task.dueAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatDue(task.dueAt)}</span>
                </>
              )}

              {isCarried && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold bg-[var(--pill-progress-bg)] text-[var(--pill-progress-ink)]">
                    <RotateCcw size={11} aria-hidden="true" />
                    Moved tomorrow{task.carriedCount > 1 ? ` (${task.carriedCount}x)` : ''}
                  </span>
                </>
              )}

              {task.autoUrgent && !isDone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[var(--q1-ink)]">Due &lt;48h</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0 pt-0.5 @[420px]:pt-0">
          {onToggleTop3 && !isDone && (
            <button
              type="button"
              onClick={() => onToggleTop3(task.id)}
              aria-label={isTop3 ? `Remove "${task.title}" from Top 3` : `Pin "${task.title}" to Top 3`}
              aria-pressed={isTop3}
              title="Pin as Top 3 priority"
              className={`min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${
                isTop3
                  ? 'text-[var(--q3-ink)] bg-[var(--q3-bg)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]'
              }`}
            >
              <Star size={15} fill={isTop3 ? 'currentColor' : 'none'} />
            </button>
          )}

          {task.quadrant === 'Q2' && !isDone && (
            <button
              type="button"
              onClick={() => downloadTaskIcs(task)}
              aria-label={`Schedule ${task.title} on calendar`}
              title="Download .ics calendar invite"
              className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--brand-accent-ink)] hover:bg-[var(--q2-bg)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
            >
              <CalendarPlus size={15} />
            </button>
          )}

          {onStartFocus && !isDone && (
            <button
              type="button"
              onClick={() => onStartFocus(task)}
              aria-label={`Start focus timer for ${task.title}`}
              title="Start focus"
              className={`min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${
                isFocusing
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]'
              }`}
            >
              <Play size={15} />
            </button>
          )}

          {onEditTask && (
            <button
              type="button"
              onClick={() => onEditTask(task)}
              aria-label={`Edit "${task.title}"`}
              title="Edit (E)"
              className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)] opacity-80 group-hover:opacity-100 focus:opacity-100 transition-opacity focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
            >
              <Pencil size={15} aria-hidden="true" />
            </button>
          )}

          <div ref={moveMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowMoveMenu((prev) => !prev)}
              aria-label={`Move ${task.title} to another quadrant`}
              title="Move box"
              className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
            >
              <ArrowRightLeft size={15} />
            </button>

            {showMoveMenu && (
              <div className="absolute right-0 top-11 z-[var(--z-dropdown)] w-56 rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-lg p-1.5 space-y-0.5">
                {(['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    aria-label={`Move to ${QUADRANT_META[q].label}`}
                    onClick={() => {
                      onMoveQuadrant(task.id, q);
                      setShowMoveMenu(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-[12px] text-xs font-medium flex items-center justify-between gap-2 transition-colors min-h-[44px] ${
                      task.quadrant === q
                        ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] font-semibold'
                        : 'text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block font-semibold truncate">{QUADRANT_META[q].label}</span>
                      <span className="block text-[10px] text-[var(--ink-muted)] font-normal truncate">
                        {q} · {QUADRANT_META[q].subtitle}
                      </span>
                    </div>
                    {task.quadrant === q && <Check size={13} className="shrink-0" aria-hidden="true" />}
                  </button>
                ))}
                {onSkipToday && task.repeatId && !isDone && (
                  <>
                    <div className="my-1 border-t border-[var(--border-hairline)]" />
                    <button
                      type="button"
                      onClick={() => {
                        onSkipToday(task.id);
                        setShowMoveMenu(false);
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-[12px] text-xs font-semibold flex items-center gap-2 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] min-h-[44px]"
                    >
                      <SkipForward size={13} aria-hidden="true" />
                      Skip today
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onDelete(task.id)}
            aria-label={`Delete ${task.title}`}
            title="Delete task"
            className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--ink-muted)] hover:text-red-600 hover:bg-[var(--q1-bg)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}
