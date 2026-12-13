import React, { useState } from 'react';
import { CalendarClock, Clock, Lightbulb, Pencil, Sparkles, X } from 'lucide-react';
import { InfoTip } from '../components/InfoTip';
import { StatBar } from '../components/StatBar';
import { computeEstimateAccuracy, computeOverloadSummary, QUADRANT_META } from '../lib/rewindLogic';
import { RewindStoreState, RoutePath, Task } from '../types/rewind';

const TIME_SLOTS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
];

interface PlanPageProps {
  state: RewindStoreState;
  onAssignSlot: (taskId: string, slot: string | null) => void;
  onUpdateEstimate: (taskId: string, estimateMin: number) => void;
  onUpdateAvailableHours: (hours: number) => void;
  onEditTask: (task: Task) => void;
  onNavigate: (route: RoutePath) => void;
}

export function PlanPage({
  state,
  onAssignSlot,
  onUpdateEstimate,
  onUpdateAvailableHours,
  onEditTask,
  onNavigate,
}: PlanPageProps) {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);

  const activeTasks = state.tasks.filter((t) => t.status === 'todo' || t.status === 'carried');
  const unscheduled = activeTasks.filter((t) => !t.plannedStart);
  const availableHours = state.profile.dailyAvailableHours ?? 6;
  const overload = computeOverloadSummary(state.tasks, availableHours);
  const estimateInsight = computeEstimateAccuracy(state.tasks, state.timeLogs);

  const plannedHours = (overload.plannedMinutes / 60).toFixed(1).replace(/\.0$/, '');
  const fillPct = Math.min(100, Math.round((overload.plannedMinutes / overload.availableMinutes) * 100));

  const tasksInSlot = (slot: string): Task[] =>
    activeTasks.filter((t) => t.plannedStart === slot);

  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropSlot = (e: React.DragEvent, slot: string) => {
    e.preventDefault();
    setDragOverSlot(null);
    const taskId = e.dataTransfer.getData('text/plain') || selectedTaskId;
    if (taskId) {
      onAssignSlot(taskId, slot);
      setSelectedTaskId(null);
    }
  };

  const applySuggestedMultiplier = () => {
    if (!estimateInsight || estimateInsight.averageRatio <= 1) return;
    unscheduled.slice(0, 3).forEach((t) => {
      const nextEst = Math.min(240, Math.max(10, Math.round(t.estimateMin * estimateInsight.averageRatio)));
      onUpdateEstimate(t.id, nextEst);
    });
  };

  return (
    <div className="space-y-5">
      {/* Header + Planned vs Available Hours */}
      <section className="bento-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <CalendarClock size={20} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
            <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Plan</h1>
            <InfoTip
              label="Scheduling guide"
              text="Drag a task onto a time slot, or tap a task then tap a slot."
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div>
              <label htmlFor="plan-avail-hours" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Daily hours
              </label>
              <select
                id="plan-avail-hours"
                value={availableHours}
                onChange={(e) => onUpdateAvailableHours(Number(e.target.value))}
                className="px-3.5 py-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base font-semibold min-h-[44px]"
              >
                {[3, 4, 5, 6, 8, 10, 12].map((h) => (
                  <option key={h} value={h}>
                    {h}h
                  </option>
                ))}
              </select>
            </div>
            <div className="w-full sm:w-56">
              <StatBar
                label="Capacity"
                valueText={`${plannedHours}h / ${availableHours}h`}
                percentage={fillPct}
                accentColor={overload.isOverloaded ? 'var(--q1-accent)' : undefined}
              />
            </div>
          </div>
        </div>

        {overload.isOverloaded && (
          <div className="rounded-[16px] bg-[var(--q3-bg)] border border-[var(--q3-border)] p-3.5 text-xs font-semibold text-[var(--q3-ink)]">
            {plannedHours}h planned in {availableHours}h. Move low-priority tasks.
          </div>
        )}

        {/* Estimate vs Actual Learning */}
        {estimateInsight && (
          <div className="rounded-[16px] bg-[var(--q2-bg)] border border-[var(--q2-border)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-[var(--q2-ink)]">
              <Lightbulb size={17} className="shrink-0" aria-hidden="true" />
              <span>{estimateInsight.suggestionText}</span>
            </div>
            {estimateInsight.averageRatio >= 1.25 && unscheduled.length > 0 && (
              <button
                type="button"
                onClick={applySuggestedMultiplier}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
              >
                <Sparkles size={13} aria-hidden="true" />
                Adjust times
              </button>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Unscheduled Queue */}
        <aside className="lg:col-span-5 bento-panel p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Queue ({unscheduled.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/focus')}
              className="min-h-[44px] px-1 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline"
            >
              Focus
            </button>
          </div>
          {unscheduled.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-6 text-center border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 rounded-[18px]">
              All tasks scheduled.
            </p>
          ) : (
            <div className="space-y-2">
              {unscheduled.map((task) => {
                const selected = selectedTaskId === task.id;
                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, task.id)}
                    onClick={() => setSelectedTaskId(selected ? null : task.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTaskId(selected ? null : task.id);
                      }
                    }}
                    className={`p-3.5 rounded-[16px] border cursor-pointer transition-all ${
                      selected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/60'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                        {task.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] text-[11px] font-bold">
                          {QUADRANT_META[task.quadrant].label}
                        </span>
                        <button
                          type="button"
                          aria-label={`Edit "${task.title}"`}
                          title="Edit"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditTask(task);
                          }}
                          className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                        >
                          <Pencil size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1.5 text-xs text-[var(--ink-muted)]">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock size={12} aria-hidden="true" />
                        {task.estimateMin}m
                      </span>
                      <span>{selected ? 'Tap slot →' : 'Schedule'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Day Timeline */}
        <section className="lg:col-span-7 bento-panel p-5 space-y-2.5">
          <h2 className="text-base font-bold text-[var(--ink-primary)] mb-2">Timeline</h2>
          {TIME_SLOTS.map((slot) => {
            const slotTasks = tasksInSlot(slot);
            const isOver = dragOverSlot === slot;
            return (
              <div
                key={slot}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverSlot(slot);
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleDropSlot(e, slot)}
                onClick={() => {
                  if (selectedTaskId) {
                    onAssignSlot(selectedTaskId, slot);
                    setSelectedTaskId(null);
                  }
                }}
                className={`flex items-start gap-3 p-2.5 rounded-xl border transition-colors min-h-[54px] ${
                  isOver || selectedTaskId
                    ? 'border-[var(--brand-primary)]/60 bg-[var(--brand-primary-soft)]/25'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50'
                }`}
              >
                <span className="text-xs font-mono-tabular font-semibold text-[var(--ink-muted)] w-12 pt-1.5 shrink-0">
                  {slot}
                </span>
                <div className="flex-1 space-y-1.5">
                  {slotTasks.length === 0 ? (
                    <span className="text-xs text-[var(--ink-muted)] block pt-1.5">
                      {selectedTaskId ? 'Tap slot' : 'Free'}
                    </span>
                  ) : (
                    slotTasks.map((t) => (
                      <div
                        key={t.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, t.id)}
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTask(t);
                        }}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs cursor-pointer hover:border-[var(--brand-primary)]/50"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--ink-primary)] break-words">{t.title}</span>
                          <span className="text-[var(--ink-muted)] ml-2 tabular-nums">
                            {t.estimateMin}m
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAssignSlot(t.id, null);
                          }}
                          aria-label={`Unschedule ${t.title}`}
                          className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-red-600 shrink-0"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
