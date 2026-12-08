import React, { useState } from 'react';
import { AlertCircle, CalendarClock, Forward, Plus, Trash2 } from 'lucide-react';
import { QUADRANT_META } from '../lib/rewindLogic';
import { Quadrant, Task } from '../types/rewind';
import { TaskCard } from './TaskCard';

interface QuadrantCardProps {
  quadrant: Quadrant;
  tasks: Task[];
  activeTimerTaskId?: string | null;
  highlighted?: boolean;
  onToggleDone: (taskId: string) => void;
  onMoveQuadrant: (taskId: string, quadrant: Quadrant) => void;
  onDelete: (taskId: string) => void;
  onStartFocus?: (task: Task) => void;
  onQuickAddInQuadrant?: (quadrant: Quadrant) => void;
}

const QUADRANT_THEMES: Record<
  Quadrant,
  {
    headerBg: string;
    headerText: string;
    border: string;
    icon: typeof AlertCircle;
  }
> = {
  Q1: {
    headerBg: 'bg-[var(--q1-bg)]',
    headerText: 'text-[var(--q1-ink)]',
    border: 'border-[var(--q1-border)]',
    icon: AlertCircle,
  },
  Q2: {
    headerBg: 'bg-[var(--q2-bg)]',
    headerText: 'text-[var(--q2-ink)]',
    border: 'border-[var(--q2-border)]',
    icon: CalendarClock,
  },
  Q3: {
    headerBg: 'bg-[var(--q3-bg)]',
    headerText: 'text-[var(--q3-ink)]',
    border: 'border-[var(--q3-border)]',
    icon: Forward,
  },
  Q4: {
    headerBg: 'bg-[var(--q4-bg)]',
    headerText: 'text-[var(--q4-ink)]',
    border: 'border-[var(--q4-border)]',
    icon: Trash2,
  },
};

export function QuadrantCard({
  quadrant,
  tasks,
  activeTimerTaskId,
  highlighted = false,
  onToggleDone,
  onMoveQuadrant,
  onDelete,
  onStartFocus,
  onQuickAddInQuadrant,
}: QuadrantCardProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const meta = QUADRANT_META[quadrant];
  const theme = QUADRANT_THEMES[quadrant];
  const Icon = theme.icon;

  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const taskId = e.dataTransfer.getData('text/plain');
    if (taskId) {
      onMoveQuadrant(taskId, quadrant);
    }
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      aria-label={`${meta.code} ${meta.label}`}
      className={`flex flex-col bento-panel transition-all ${
        isDragOver || highlighted
          ? 'border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/20'
          : quadrant === 'Q2'
            ? 'border-[var(--q2-border)]'
            : 'border-[var(--border-hairline)]'
      }`}
    >
      {/* Quadrant Header */}
      <div className={`px-5 py-4 rounded-t-[23px] border-b ${theme.headerBg} ${theme.border}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Icon size={17} className={`${theme.headerText} shrink-0`} />
            <h2 className={`text-[15px] font-bold truncate ${theme.headerText}`}>
              {meta.code} · {meta.label}
            </h2>
            {quadrant === 'Q2' && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] shrink-0">
                Focus
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className={`px-2 py-0.5 rounded-full bg-[var(--bg-surface)]/80 text-xs font-bold tabular-nums ${theme.headerText}`}>
              {tasks.length}
            </span>
            {onQuickAddInQuadrant && (
              <button
                type="button"
                onClick={() => onQuickAddInQuadrant(quadrant)}
                aria-label={`Add task to ${meta.code}`}
                className={`min-w-[44px] min-h-[44px] -my-1.5 rounded-[13px] border border-[var(--border-hairline)] flex items-center justify-center bg-[var(--bg-surface)] ${theme.headerText} hover:scale-[1.03] transition-transform`}
              >
                <Plus size={16} />
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-[var(--ink-secondary)] mt-1">{meta.action}</p>
      </div>

      {/* Quadrant Task Dropzone */}
      <div className="p-4 space-y-2.5 flex-1 min-h-[180px]">
        {tasks.length === 0 ? (
          <div className="h-full min-h-[140px] rounded-[18px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 flex flex-col items-center justify-center text-center p-4">
            <p className="text-xs font-medium text-[var(--ink-muted)]">{meta.description}</p>
            {onQuickAddInQuadrant && (
              <button
                type="button"
                onClick={() => onQuickAddInQuadrant(quadrant)}
                className="mt-2.5 min-h-[44px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)]"
              >
                + Add to {meta.code}
              </button>
            )}
          </div>
        ) : (
          tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              activeTimerTaskId={activeTimerTaskId}
              onToggleDone={onToggleDone}
              onMoveQuadrant={onMoveQuadrant}
              onDelete={onDelete}
              onStartFocus={onStartFocus}
              draggable
              onDragStart={handleDragStart}
            />
          ))
        )}
      </div>
    </section>
  );
}
