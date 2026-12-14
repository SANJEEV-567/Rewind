import { useEffect, useState } from 'react';
import { BatteryCharging, Check, Frown, Meh, Smile } from 'lucide-react';
import { Review, Task } from '../types/rewind';

interface ReviewFormProps {
  dateKey: string;
  existingReview?: Review;
  q2Tasks: Task[];
  onSubmit: (payload: {
    date: string;
    mood: number;
    energy: number;
    wentWell: string;
    didnt: string;
    fix: string;
    q2WatchTaskId: string | null;
  }) => void;
}

const MOOD_OPTIONS = [
  { value: 1, label: 'Rough', icon: Frown },
  { value: 2, label: 'Low', icon: Frown },
  { value: 3, label: 'Steady', icon: Meh },
  { value: 4, label: 'Good', icon: Smile },
  { value: 5, label: 'Great', icon: Smile },
];

export function ReviewForm({ dateKey, existingReview, q2Tasks, onSubmit }: ReviewFormProps) {
  const draftKey = `rewind_review_draft_${dateKey}`;
  const loadDraft = () => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      return raw ? (JSON.parse(raw) as Partial<Review>) : null;
    } catch {
      return null;
    }
  };
  const draft = existingReview ? null : loadDraft();

  const [mood, setMood] = useState<number>(existingReview?.mood ?? draft?.mood ?? 4);
  const [energy, setEnergy] = useState<number>(existingReview?.energy ?? draft?.energy ?? 3);
  const [wentWell, setWentWell] = useState<string>(existingReview?.wentWell ?? draft?.wentWell ?? '');
  const [didnt, setDidnt] = useState<string>(existingReview?.didnt ?? draft?.didnt ?? '');
  const [fix, setFix] = useState<string>(existingReview?.fix ?? draft?.fix ?? '');
  const [q2WatchTaskId, setQ2WatchTaskId] = useState<string>(
    existingReview?.q2WatchTaskId ?? draft?.q2WatchTaskId ?? ''
  );
  const [step, setStep] = useState<number>(1);
  const [saved, setSaved] = useState(false);

  const STEPS = [
    { id: 1, label: 'Mood' },
    { id: 2, label: 'Went well' },
    { id: 3, label: 'Was hard' },
    { id: 4, label: 'Fix' },
  ];

  useEffect(() => {
    if (!existingReview) return;
    setMood(existingReview.mood);
    setEnergy(existingReview.energy ?? 3);
    setWentWell(existingReview.wentWell);
    setDidnt(existingReview.didnt);
    setFix(existingReview.fix);
    setQ2WatchTaskId(existingReview.q2WatchTaskId ?? '');
  }, [existingReview]);

  useEffect(() => {
    if (wentWell || didnt || fix) {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ mood, energy, wentWell, didnt, fix, q2WatchTaskId })
      );
    }
  }, [draftKey, mood, energy, wentWell, didnt, fix, q2WatchTaskId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      date: dateKey,
      mood,
      energy,
      wentWell: wentWell.trim(),
      didnt: didnt.trim(),
      fix: fix.trim(),
      q2WatchTaskId: q2WatchTaskId || null,
    });
    sessionStorage.removeItem(draftKey);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bento-panel p-5 sm:p-7 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Night Review
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
            {dateKey}
          </p>
        </div>
        <span className="inline-flex px-2.5 py-0.5 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] text-xs font-semibold tabular-nums">
          {step}/4
        </span>
      </div>

      {/* 4 quick clickable steps */}
      <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Review steps">
        {STEPS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={step === item.id}
            onClick={() => setStep(item.id)}
            className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold transition-colors truncate ${
              step === item.id
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {item.id}. {item.label}
          </button>
        ))}
      </div>

      {/* Step 1: Mood + Energy Selectors (1-5) */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <span className="block text-sm font-semibold text-[var(--ink-primary)] mb-2">
              Mood (1–5)
            </span>
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {MOOD_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mood === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMood(opt.value)}
                    aria-pressed={active}
                    className={`min-h-[52px] px-1 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-bold'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span className="text-[11px] sm:text-xs tabular-nums text-center leading-tight">
                      <span className="font-bold">{opt.value}</span>
                      <span className="hidden sm:inline"> · {opt.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)] mb-2">
              <BatteryCharging size={16} className="text-[var(--brand-primary)]" aria-hidden="true" />
              Energy (1–5)
            </span>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((val) => {
                const active = energy === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setEnergy(val)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-xl border text-xs font-semibold tabular-nums transition-all ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-bold'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {val}/5
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Went well? */}
      {step === 2 && (
        <div>
          <label htmlFor="review-went-well" className="block text-sm font-semibold text-[var(--ink-primary)] mb-1.5">
            Went well?
          </label>
          <input
            id="review-went-well"
            type="text"
            value={wentWell}
            onChange={(e) => setWentWell(e.target.value)}
            placeholder="Finished DBMS assignment"
            className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
          />
        </div>
      )}

      {/* Step 3: Was hard? */}
      {step === 3 && (
        <div>
          <label htmlFor="review-didnt" className="block text-sm font-semibold text-[var(--ink-primary)] mb-1.5">
            Was hard?
          </label>
          <input
            id="review-didnt"
            type="text"
            value={didnt}
            onChange={(e) => setDidnt(e.target.value)}
            placeholder="Too many afternoon pings"
            className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
          />
        </div>
      )}

      {/* Step 4: Fix tomorrow? */}
      {step === 4 && (
        <div className="space-y-4">
          <div>
            <label htmlFor="review-fix" className="block text-sm font-semibold text-[var(--ink-primary)] mb-1.5">
              Fix tomorrow?
            </label>
            <input
              id="review-fix"
              type="text"
              value={fix}
              onChange={(e) => setFix(e.target.value)}
              placeholder="45m resume block first"
              className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          {q2Tasks.length > 0 && (
            <div>
              <label htmlFor="review-q2-watch" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                Watch Schedule task
              </label>
              <select
                id="review-q2-watch"
                value={q2WatchTaskId}
                onChange={(e) => setQ2WatchTaskId(e.target.value)}
                className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)]"
              >
                <option value="">None</option>
                {q2Tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="px-4 py-2.5 rounded-[14px] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] min-h-[44px]"
            >
              Back
            </button>
          )}
          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(4, s + 1))}
              className="px-5 py-2.5 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold transition-colors min-h-[44px]"
            >
              Next
            </button>
          ) : (
            <button
              type="submit"
              className="px-6 py-2.5 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold transition-colors min-h-[44px]"
            >
              {existingReview ? 'Update' : 'Save'}
            </button>
          )}
        </div>

        {saved && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--success-ink)]">
            <Check size={15} aria-hidden="true" />
            Saved (+15)
          </span>
        )}
      </div>
    </form>
  );
}
