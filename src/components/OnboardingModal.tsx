import { useState } from 'react';
import { BookOpen, Briefcase, Check, Dumbbell, Layers, MoonStar, Sparkles } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { computeQuadrant } from '../lib/rewindLogic';
import { Logo } from './Logo';

type GoalOption = 'study' | 'fitness' | 'work' | 'mix';

interface DraftTask {
  title: string;
  urgent: boolean;
  important: boolean;
  estimateMin: number;
}

const GOAL_PLACEHOLDERS: Record<GoalOption, string[]> = {
  study: [
    'e.g., Review lecture notes for upcoming quiz',
    'e.g., Submit upcoming lab assignment',
    'e.g., Block 30m Q2 deep-study session',
  ],
  fitness: [
    'e.g., 45m strength or cardio session',
    'e.g., Prep balanced lunch for tomorrow',
    'e.g., Pack gym gear before evening',
  ],
  work: [
    'e.g., Outline key project milestone',
    'e.g., Finish deliverable before deadline',
    'e.g., Batch inbox & chat replies at 5 PM',
  ],
  mix: [
    'e.g., Top priority deadline for today',
    'e.g., Deep Q2 work block (30–45m)',
    'e.g., 30m movement or brisk evening walk',
  ],
};

function createEmptyStarterTasks(): DraftTask[] {
  return [
    { title: '', urgent: false, important: true, estimateMin: 30 },
    { title: '', urgent: true, important: true, estimateMin: 45 },
    { title: '', urgent: false, important: true, estimateMin: 30 },
  ];
}

interface OnboardingModalProps {
  isOpen: boolean;
  initialGoal?: GoalOption;
  initialReminderTime?: string;
  onComplete: (payload: {
    goal: GoalOption;
    tasks: DraftTask[];
    reviewReminderTime: string;
    analyticsConsent: boolean;
  }) => Promise<void> | void;
  onSkip: () => void;
}

export function OnboardingModal({
  isOpen,
  initialGoal = 'study',
  initialReminderTime = '21:30',
  onComplete,
  onSkip,
}: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [goal, setGoal] = useState<GoalOption>(initialGoal);
  const [tasks, setTasks] = useState<DraftTask[]>(createEmptyStarterTasks);
  const [reminderTime, setReminderTime] = useState(initialReminderTime);
  const [analyticsConsent, setAnalyticsConsent] = useState(false);
  const [saving, setSaving] = useState(false);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const handleSelectGoal = (nextGoal: GoalOption) => {
    setGoal(nextGoal);
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      const validTasks = tasks.filter((t) => t.title.trim().length > 0);
      await onComplete({
        goal,
        tasks: validTasks,
        reviewReminderTime: reminderTime,
        analyticsConsent,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center bg-[#18191D]/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full sm:max-w-xl bg-[var(--bg-surface)] rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-hairline)] shadow-2xl max-h-[90dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-7 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="mb-2">
              <Logo variant="lockup" size="sm" decorative />
            </div>
            <span className="text-xs font-bold text-[var(--brand-accent-ink)] tabular-nums">
              Step {step}/3
            </span>
            <h2 id="onboarding-title" className="text-xl font-bold text-[var(--ink-primary)] mt-0.5">
              {step === 1 && 'Pick your focus'}
              {step === 2 && 'Add first tasks'}
              {step === 3 && 'Set night review'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] min-h-[44px] px-2"
          >
            Skip
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-[var(--brand-primary)]' : 'bg-[var(--border-hairline)]'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--ink-secondary)]">
              Sets helpful task hints for your week.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(
                [
                  { id: 'study', label: 'Study', desc: 'Classes & exams', icon: BookOpen },
                  { id: 'fitness', label: 'Health', desc: 'Sleep & training', icon: Dumbbell },
                  { id: 'work', label: 'Work', desc: 'Projects & jobs', icon: Briefcase },
                  { id: 'mix', label: 'Mix', desc: 'All areas', icon: Layers },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = goal === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectGoal(item.id)}
                    className={`p-4 rounded-xl border text-left transition-all min-h-[104px] ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--ink-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    <Icon
                      size={20}
                      className={active ? 'text-[var(--brand-primary)]' : 'text-[var(--ink-muted)]'}
                    />
                    <p className="text-sm font-bold mt-2">{item.label}</p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">{item.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--ink-secondary)]">
              Optional. Leave blank to start empty.
            </p>
            <div className="space-y-2.5">
              {tasks.map((task, idx) => {
                const q = computeQuadrant(task.urgent, task.important);
                return (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Your task ${idx + 1}`}
                        placeholder={GOAL_PLACEHOLDERS[goal][idx]}
                        value={task.title}
                        onChange={(e) =>
                          setTasks((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                          )
                        }
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)] min-h-[44px]"
                      />
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                        {q}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setTasks((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, urgent: !item.urgent } : item
                            )
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg border font-medium min-h-[44px] ${
                          task.urgent
                            ? 'bg-[var(--q1-bg)] border-[var(--q1-border)] text-[var(--q1-ink)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                        }`}
                      >
                        Due soon: {task.urgent ? 'Yes' : 'No'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTasks((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, important: !item.important } : item
                            )
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg border font-medium min-h-[44px] ${
                          task.important
                            ? 'bg-[var(--q2-bg)] border-[var(--q2-border)] text-[var(--q2-ink)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                        }`}
                      >
                        Matters: {task.important ? 'Yes' : 'No'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2">
              <div className="flex items-center gap-2">
                <MoonStar size={18} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
                <label htmlFor="onboard-reminder" className="text-sm font-bold text-[var(--ink-primary)]">
                  Reminder time
                </label>
              </div>
              <input
                id="onboard-reminder"
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base font-mono-tabular min-h-[44px]"
              />
              <p className="text-xs text-[var(--ink-muted)]">
                30-second check-in before bed.
              </p>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[var(--border-hairline)] cursor-pointer">
              <input
                type="checkbox"
                checked={analyticsConsent}
                onChange={(e) => setAnalyticsConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[var(--brand-primary)]"
              />
              <span className="text-xs text-[var(--ink-secondary)]">
                <strong className="text-[var(--ink-primary)] block">Anonymous usage stats</strong>
                Task text stays private.
              </span>
            </label>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="px-4 py-2.5 rounded-full border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] min-h-[44px]"
            >
              Back
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <Sparkles size={14} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
              Takes 1 minute
            </span>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="px-5 py-2.5 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[44px]"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="px-5 py-2.5 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-sm font-semibold inline-flex items-center gap-1.5 min-h-[44px]"
            >
              <Check size={16} aria-hidden="true" />
              {saving ? 'Saving...' : 'Finish'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
