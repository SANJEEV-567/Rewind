import { useEffect, useRef, useState } from 'react';
import { Clock, Pause, Play, SkipForward, Target, Trash2, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { RepeatConfigInput } from '../lib/apiClient';
import {
  computeQuadrant,
  formatRepeatSummary,
  getDatePartsInTimezone,
  isDueWithin48Hours,
  QUADRANT_META,
} from '../lib/rewindLogic';
import { CreateTaskInputSchema } from '../lib/sharedSchemas';
import { Task, TaskRepeat, TaskScope } from '../types/rewind';
import { RepeatSelector } from './RepeatSelector';

interface EditTaskModalProps {
  task: Task | null;
  repeatRule?: TaskRepeat | null;
  timezone?: string;
  onClose: () => void;
  onSaveTask: (
    task: Task,
    updates: {
      title: string;
      notes: string;
      urgent: boolean;
      important: boolean;
      dueAt: string | null;
      estimateMin: number;
      expectedUpdatedAt?: string;
      scope: TaskScope;
      repeat?: RepeatConfigInput | null;
    }
  ) => void;
  onDeleteTask: (task: Task, scope: TaskScope) => void;
  onSkipToday?: (taskId: string) => void;
  onTogglePauseRepeat?: (repeatId: string, paused: boolean) => void;
}

function isoToLocalInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function EditTaskModal({
  task,
  repeatRule,
  timezone,
  onClose,
  onSaveTask,
  onDeleteTask,
  onSkipToday,
  onTogglePauseRepeat,
}: EditTaskModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueLocal, setDueLocal] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [important, setImportant] = useState(true);
  const [estimateMin, setEstimateMin] = useState(25);
  const [repeat, setRepeat] = useState<RepeatConfigInput | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [scopePrompt, setScopePrompt] = useState<'save' | 'delete' | null>(null);

  const titleRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setNotes(task.notes ?? '');
    setDueLocal(isoToLocalInputValue(task.dueAt));
    setUrgent(task.urgent);
    setImportant(task.important);
    setEstimateMin(task.estimateMin);
    setRepeat(
      repeatRule
        ? {
            frequency: repeatRule.frequency,
            daysOfWeek: repeatRule.daysOfWeek,
            startDate: repeatRule.startDate,
            endDate: repeatRule.endDate ?? null,
            timeOfDay: repeatRule.timeOfDay ?? null,
          }
        : null
    );
    setErrorMsg('');
    setScopePrompt(null);
    window.setTimeout(() => titleRef.current?.focus(), 40);
  }, [task, repeatRule]);

  useEscapeKey(Boolean(task), () => {
    if (scopePrompt) {
      setScopePrompt(null);
    } else {
      onClose();
    }
  });
  useBodyScrollLock(Boolean(task));

  if (!task) return null;

  const isCompleted = task.status === 'done';
  const isRepeating = Boolean(task.repeatId);
  const dueIso = dueLocal ? new Date(dueLocal).toISOString() : null;
  const autoUrgentTriggered = !isCompleted && !urgent && isDueWithin48Hours(dueIso);
  const effectiveUrgent = urgent || autoUrgentTriggered;
  const computedQuadrant = computeQuadrant(effectiveUrgent, important);
  const qMeta = QUADRANT_META[computedQuadrant];
  const todayKey = getDatePartsInTimezone(new Date(), timezone).dateKey;

  const extractTimeOfDay = (): string | null => {
    if (!dueLocal) return repeat?.timeOfDay ?? null;
    const match = dueLocal.match(/T(\d{2}:\d{2})$/);
    return match ? match[1] : repeat?.timeOfDay ?? null;
  };

  const buildValidatedUpdates = () => {
    const parsed = CreateTaskInputSchema.safeParse({
      title,
      notes,
      urgent: effectiveUrgent,
      important,
      dueAt: dueIso,
      estimateMin: Number(estimateMin),
      repeat: isCompleted ? undefined : repeat,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check fields and try again.');
      return null;
    }
    const repeatPayload = repeat
      ? {
          ...repeat,
          timeOfDay: extractTimeOfDay(),
        }
      : null;

    return {
      title: parsed.data.title,
      notes: parsed.data.notes,
      urgent: effectiveUrgent,
      important,
      dueAt: dueIso,
      estimateMin: parsed.data.estimateMin,
      expectedUpdatedAt: task.updatedAt,
      repeat: isCompleted ? undefined : repeatPayload,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = buildValidatedUpdates();
    if (!payload) return;

    if (isRepeating && !isCompleted) {
      setScopePrompt('save');
      return;
    }
    onSaveTask(task, { ...payload, scope: 'one' });
    onClose();
  };

  const handleConfirmScope = (scope: TaskScope) => {
    if (scopePrompt === 'delete') {
      onDeleteTask(task, scope);
      onClose();
      return;
    }
    const payload = buildValidatedUpdates();
    if (!payload) return;
    onSaveTask(task, { ...payload, scope });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center bg-[#18191D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-task-heading"
    >
      <div className="w-full sm:max-w-lg bg-[var(--bg-surface)] rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-hairline)] shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <h2 id="edit-task-heading" className="text-lg font-bold text-[var(--ink-primary)]">
              Edit task
            </h2>
            <button
              type="button"
              onClick={onClose}
              title="Close"
              aria-label="Close modal"
              className="min-w-[44px] min-h-[44px] rounded-[14px] flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {scopePrompt ? (
            <div className="space-y-4 py-1">
              <div>
                <h3 className="text-base font-bold text-[var(--ink-primary)]">
                  {scopePrompt === 'delete' ? 'Delete repeat?' : 'Edit repeat?'}
                </h3>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  {repeatRule
                    ? formatRepeatSummary(
                        repeatRule.frequency,
                        repeatRule.daysOfWeek,
                        repeatRule.endDate,
                        repeatRule.paused
                      )
                    : 'Choose which tasks to change.'}
                </p>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleConfirmScope('one')}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)] text-left text-sm font-semibold text-[var(--ink-primary)]"
                >
                  Just this
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmScope('future')}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)] text-left text-sm font-semibold text-[var(--ink-primary)]"
                >
                  This and future
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmScope('all')}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)] text-left text-sm font-semibold text-[var(--ink-primary)]"
                >
                  All
                </button>
              </div>

              <button
                type="button"
                onClick={() => setScopePrompt(null)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {isCompleted && (
                <div className="rounded-xl bg-[var(--mint-bg)] border border-[var(--mint-border)] px-3.5 py-2 text-xs font-medium text-[var(--mint-ink)]">
                  Done task: edit title and notes only.
                </div>
              )}

              <div>
                <label htmlFor="edit-task-title" className="block text-sm font-semibold text-[var(--ink-primary)] mb-1">
                  Title
                </label>
                <input
                  ref={titleRef}
                  id="edit-task-title"
                  type="text"
                  maxLength={200}
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
                {errorMsg && (
                  <p role="alert" className="text-xs font-medium text-red-600 mt-1">
                    {errorMsg}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="edit-task-notes" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                  Notes
                </label>
                <textarea
                  id="edit-task-notes"
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details"
                  className="w-full min-h-[68px] px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>

              {!isCompleted && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={effectiveUrgent}
                      onClick={() => setUrgent((p) => !p)}
                      className={`p-3 rounded-[16px] border text-left transition-all min-h-[52px] flex items-center justify-between gap-2 ${
                        effectiveUrgent
                          ? 'bg-[var(--q1-bg)] border-[var(--q1-border)] text-[var(--q1-ink)]'
                          : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                        <Clock size={14} aria-hidden="true" />
                        Due soon?
                      </span>
                      <span className="text-xs font-semibold shrink-0">
                        {effectiveUrgent ? 'Yes' : 'No'}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={important}
                      onClick={() => setImportant((p) => !p)}
                      className={`p-3 rounded-[16px] border text-left transition-all min-h-[52px] flex items-center justify-between gap-2 ${
                        important
                          ? 'bg-[var(--q2-bg)] border-[var(--q2-border)] text-[var(--q2-ink)]'
                          : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                        <Target size={14} aria-hidden="true" />
                        Matters?
                      </span>
                      <span className="text-xs font-semibold shrink-0">
                        {important ? 'Yes' : 'No'}
                      </span>
                    </button>
                  </div>

                  <div className="rounded-xl px-3.5 py-2 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--ink-muted)]">Goes to:</span>
                    <div className="text-right min-w-0">
                      <p className="font-bold text-[var(--ink-primary)]">{qMeta.label}</p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {qMeta.code} · {qMeta.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="edit-task-due" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                        Due date
                      </label>
                      <input
                        id="edit-task-due"
                        type="datetime-local"
                        value={dueLocal}
                        onChange={(e) => setDueLocal(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-task-estimate" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                        Estimate (min)
                      </label>
                      <input
                        id="edit-task-estimate"
                        type="number"
                        min={5}
                        max={480}
                        step={5}
                        value={estimateMin}
                        onChange={(e) => setEstimateMin(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base tabular-nums text-[var(--ink-primary)]"
                      />
                    </div>
                  </div>

                  <RepeatSelector
                    value={repeat}
                    onChange={setRepeat}
                    minEndDate={todayKey}
                  />

                  {repeatRule && onTogglePauseRepeat && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)]">
                      <span className="text-xs text-[var(--ink-muted)]">
                        {repeatRule.paused ? 'Rule paused' : 'Rule active'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onTogglePauseRepeat(repeatRule.id, !repeatRule.paused)}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)]"
                      >
                        {repeatRule.paused ? (
                          <>
                            <Play size={13} aria-hidden="true" />
                            Resume
                          </>
                        ) : (
                          <>
                            <Pause size={13} aria-hidden="true" />
                            Pause
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isRepeating) {
                        setScopePrompt('delete');
                      } else {
                        onDeleteTask(task, 'one');
                        onClose();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-[var(--q1-bg)] border border-[var(--q1-border)] text-[var(--q1-ink)] text-xs font-semibold"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete
                  </button>

                  {isRepeating && !isCompleted && onSkipToday && (
                    <button
                      type="button"
                      onClick={() => {
                        onSkipToday(task.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)]"
                    >
                      <SkipForward size={14} aria-hidden="true" />
                      Skip today
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] px-4 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
