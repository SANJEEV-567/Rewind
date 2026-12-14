import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Mic,
  MicOff,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { parseTasksAiApi } from '../lib/apiClient';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { computeQuadrant, isDueWithin48Hours, QUADRANT_META } from '../lib/rewindLogic';
import { RepeatConfigInput } from '../lib/apiClient';
import { ParsedTaskCandidate, Quadrant } from '../types/rewind';
import { InfoTip } from './InfoTip';
import { RepeatSelector } from './RepeatSelector';

interface QuickAddModalProps {
  isOpen: boolean;
  initialQuadrant?: Quadrant;
  onClose: () => void;
  onCreateTasks: (
    items: {
      title: string;
      notes: string;
      urgent: boolean;
      important: boolean;
      dueAt: string | null;
      estimateMin: number;
      repeat?: RepeatConfigInput | null;
    }[]
  ) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function QuickAddModal({
  isOpen,
  initialQuadrant = 'Q2',
  onClose,
  onCreateTasks,
}: QuickAddModalProps) {
  const [mode, setMode] = useState<'fast' | 'ai'>('fast');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [important, setImportant] = useState(true);
  const [dueLocal, setDueLocal] = useState('');
  const [estimateMin, setEstimateMin] = useState(30);
  const [repeat, setRepeat] = useState<RepeatConfigInput | null>(null);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // AI + Voice State
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [candidates, setCandidates] = useState<ParsedTaskCandidate[] | null>(null);
  const [isListening, setIsListening] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const meta = QUADRANT_META[initialQuadrant];
    const savedDraft = sessionStorage.getItem('rewind_quickadd_draft');
    if (savedDraft) {
      try {
        const parsed = JSON.parse(savedDraft) as { title?: string; notes?: string; aiInput?: string };
        setTitle(parsed.title ?? '');
        setNotes(parsed.notes ?? '');
        setAiInput(parsed.aiInput ?? '');
      } catch {
        setTitle('');
        setNotes('');
        setAiInput('');
      }
    } else {
      setTitle('');
      setNotes('');
      setAiInput('');
    }
    setMode('fast');
    setUrgent(meta.urgent);
    setImportant(meta.important);
    setDueLocal('');
    setEstimateMin(30);
    setRepeat(null);
    setShowMoreOptions(false);
    setErrorMsg('');
    setAiError('');
    setCandidates(null);
    window.setTimeout(() => titleInputRef.current?.focus(), 40);
  }, [isOpen, initialQuadrant]);

  useEffect(() => {
    if (!isOpen) return;
    if (title || notes || aiInput) {
      sessionStorage.setItem('rewind_quickadd_draft', JSON.stringify({ title, notes, aiInput }));
    } else {
      sessionStorage.removeItem('rewind_quickadd_draft');
    }
  }, [isOpen, title, notes, aiInput]);

  useEscapeKey(isOpen, onClose);
  useBodyScrollLock(isOpen);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  if (!isOpen) return null;

  const dueIso = dueLocal ? new Date(dueLocal).toISOString() : null;
  const autoUrgentTriggered = !urgent && isDueWithin48Hours(dueIso);
  const effectiveUrgent = urgent || autoUrgentTriggered;
  const computedQuadrant = computeQuadrant(effectiveUrgent, important);
  const qMeta = QUADRANT_META[computedQuadrant];

  const handleFastSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setErrorMsg('Enter a task title first.');
      return;
    }

    const timeMatch = dueLocal ? dueLocal.match(/T(\d{2}:\d{2})$/) : null;
    onCreateTasks([
      {
        title: trimmed,
        notes: notes.trim(),
        urgent: effectiveUrgent,
        important,
        dueAt: dueIso,
        estimateMin,
        repeat: repeat
          ? {
              ...repeat,
              timeOfDay: timeMatch ? timeMatch[1] : repeat.timeOfDay ?? null,
            }
          : null,
      },
    ]);
    sessionStorage.removeItem('rewind_quickadd_draft');
    onClose();
  };

  const handleVoiceToggle = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setAiError('Voice input requires a browser supporting Web Speech API (Chrome or Edge).');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setAiInput((prev) => (prev ? `${prev}, ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
      setAiError('Could not capture voice audio. Type or try again.');
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setAiError('');
    setIsListening(true);
    recognition.start();
  };

  const handleAiParse = async () => {
    const trimmed = aiInput.trim();
    if (trimmed.length < 2) {
      setAiError('Describe at least one task to parse.');
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const data = await parseTasksAiApi(trimmed, new Date().toISOString());
      setCandidates(data.tasks);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Network error while reaching AI parser. Use Fast Entry offline.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleConfirmCandidates = () => {
    if (!candidates || candidates.length === 0) return;
    onCreateTasks(
      candidates.map((c) => ({
        title: c.title,
        notes: c.notes ?? '',
        urgent: c.urgent || isDueWithin48Hours(c.dueAt),
        important: c.important,
        dueAt: c.dueAt,
        estimateMin: c.estimateMin || 25,
      }))
    );
    sessionStorage.removeItem('rewind_quickadd_draft');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end sm:items-center justify-center bg-[#18191D]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-heading"
    >
      <div className="w-full sm:max-w-lg bg-[var(--bg-surface)] rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-hairline)] shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <h2 id="quick-add-heading" className="text-lg font-bold text-[var(--ink-primary)]">
              Add task
            </h2>
            <button
              type="button"
              onClick={onClose}
              title="Close"
              aria-label="Close modal"
              className="min-w-[44px] min-h-[44px] rounded-[14px] flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
            >
              <X size={18} />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => setMode('fast')}
              className={`min-h-[44px] py-2 px-3 rounded-full text-xs font-semibold transition-all ${
                mode === 'fast'
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Fast
            </button>
            <button
              type="button"
              onClick={() => setMode('ai')}
              className={`min-h-[44px] py-2 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                mode === 'ai'
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Sparkles size={13} aria-hidden="true" />
              AI &amp; Voice
            </button>
          </div>

          {mode === 'fast' ? (
            <form onSubmit={handleFastSubmit} className="space-y-4">
              <div>
                <label htmlFor="quick-task-title" className="block text-sm font-semibold text-[var(--ink-primary)] mb-1.5">
                  Task Title
                </label>
                <input
                  ref={titleInputRef}
                  id="quick-task-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="What needs doing?"
                  className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
                {errorMsg && <p className="text-xs text-red-600 mt-1">{errorMsg}</p>}
              </div>

              {/* Two Instant Toggles: Due soon? & Matters? */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={effectiveUrgent}
                  onClick={() => setUrgent((prev) => !prev)}
                  className={`p-3.5 rounded-[16px] border text-left transition-all min-h-[56px] flex items-center justify-between gap-2 ${
                    effectiveUrgent
                      ? 'bg-[var(--q1-bg)] border-[var(--q1-border)] text-[var(--q1-ink)]'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                    <Clock size={15} aria-hidden="true" />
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
                  onClick={() => setImportant((prev) => !prev)}
                  className={`p-3.5 rounded-[16px] border text-left transition-all min-h-[56px] flex items-center justify-between gap-2 ${
                    important
                      ? 'bg-[var(--q2-bg)] border-[var(--q2-border)] text-[var(--q2-ink)]'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                    <Target size={15} aria-hidden="true" />
                    Matters?
                  </span>
                  <span className="text-xs font-semibold shrink-0">{important ? 'Yes' : 'No'}</span>
                </button>
              </div>

              {/* Live Box Preview + Auto Due Soon InfoTip */}
              <div className="rounded-[16px] px-3.5 py-2.5 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-medium text-[var(--ink-muted)]">Box:</span>
                    <span className="text-sm font-bold text-[var(--ink-primary)] truncate">
                      {qMeta.label}
                    </span>
                    {autoUrgentTriggered && (
                      <span className="text-[11px] font-semibold text-[var(--q1-ink)] bg-[var(--q1-bg)] px-2 py-0.5 rounded-full">
                        &lt;48h
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)] leading-snug mt-0.5">
                    {qMeta.code} · {qMeta.subtitle}
                  </p>
                </div>
                <InfoTip
                  label="How box sorting works"
                  content="Tasks due within 48 hours turn Due soon automatically. Matters + later goes to Schedule."
                />
              </div>

              <RepeatSelector value={repeat} onChange={setRepeat} />

              {computedQuadrant === 'Q4' && (
                <div className="rounded-[14px] bg-[var(--q3-bg)] border border-[var(--q3-border)] p-3 flex items-center gap-2 text-xs text-[var(--q3-ink)]">
                  <AlertTriangle size={15} className="shrink-0" aria-hidden="true" />
                  <span>Low urgency and impact. Skip this?</span>
                </div>
              )}

              {/* Progressive Disclosure: Optional Due Date, Estimate, Notes */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowMoreOptions((prev) => !prev)}
                  aria-expanded={showMoreOptions}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <Calendar size={14} aria-hidden="true" />
                  <span>More options</span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`transition-transform ${showMoreOptions ? 'rotate-180' : ''}`}
                  />
                </button>

                {showMoreOptions && (
                  <div className="mt-2 space-y-3 pt-2 border-t border-[var(--border-hairline)]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="quick-due" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                          Due date
                        </label>
                        <input
                          id="quick-due"
                          type="datetime-local"
                          value={dueLocal}
                          onChange={(e) => setDueLocal(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label htmlFor="quick-est" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                          Estimate
                        </label>
                        <select
                          id="quick-est"
                          value={estimateMin}
                          onChange={(e) => setEstimateMin(Number(e.target.value))}
                          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)]"
                        >
                          <option value={15}>15 min</option>
                          <option value={25}>25 min</option>
                          <option value={45}>45 min</option>
                          <option value={60}>60 min</option>
                          <option value={90}>90 min</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="quick-notes" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                        Notes
                      </label>
                      <input
                        id="quick-notes"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Short note"
                        className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[46px] transition-colors"
              >
                Save task
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {!candidates ? (
                <>
                  <div>
                    <label htmlFor="ai-nl-input" className="block text-sm font-semibold text-[var(--ink-primary)] mb-1.5">
                      Brain dump
                    </label>
                    <div className="relative">
                      <textarea
                        id="ai-nl-input"
                        rows={3}
                        value={aiInput}
                        onChange={(e) => setAiInput(e.target.value)}
                        placeholder='Write tasks, separated by commas'
                        className="w-full px-4 py-3 pr-14 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                      />
                      <button
                        type="button"
                        onClick={handleVoiceToggle}
                        title={isListening ? 'Stop voice' : 'Voice capture'}
                        aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                        className={`absolute right-1.5 top-1.5 w-11 h-11 rounded-lg flex items-center justify-center transition-colors ${
                          isListening
                            ? 'bg-red-600 text-white'
                            : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--brand-primary)]'
                        }`}
                      >
                        {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                      </button>
                    </div>
                    {isListening && (
                      <p className="text-xs text-[var(--brand-accent-ink)] mt-1 font-medium">
                        Listening...
                      </p>
                    )}
                    {aiError && (
                      <div className="mt-2 p-3 rounded-xl bg-[var(--q3-bg)] border border-[var(--q3-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--q3-ink)]">
                        <span>{aiError}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setTitle(aiInput.trim());
                            setMode('fast');
                          }}
                          className="font-bold underline"
                        >
                          Use Fast
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleAiParse}
                    disabled={aiLoading}
                    className="w-full py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[46px] transition-colors"
                  >
                    {aiLoading ? 'Splitting...' : 'Split tasks'}
                  </button>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                      Review tasks ({candidates.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCandidates(null)}
                      className="text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline min-h-[44px] px-1"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {candidates.map((item, idx) => {
                      const q = computeQuadrant(item.urgent, item.important);
                      return (
                        <div
                          key={`${item.title}-${idx}`}
                          className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) =>
                                setCandidates((prev) =>
                                  prev
                                    ? prev.map((c, i) =>
                                        i === idx ? { ...c, title: e.target.value } : c
                                      )
                                    : null
                                )
                              }
                              className="flex-1 min-w-0 text-base font-semibold bg-transparent text-[var(--ink-primary)] focus:outline-none min-h-[44px]"
                            />
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                              {QUADRANT_META[q].label}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                setCandidates((prev) =>
                                  prev
                                    ? prev.map((c, i) =>
                                        i === idx ? { ...c, urgent: !c.urgent } : c
                                      )
                                    : null
                                )
                              }
                              className={`min-h-[44px] px-2.5 py-1 rounded-lg border font-medium ${
                                item.urgent
                                  ? 'bg-[var(--q1-bg)] border-[var(--q1-border)] text-[var(--q1-ink)]'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                              }`}
                            >
                              Due soon: {item.urgent ? 'Yes' : 'No'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCandidates((prev) =>
                                  prev
                                    ? prev.map((c, i) =>
                                        i === idx ? { ...c, important: !c.important } : c
                                      )
                                    : null
                                )
                              }
                              className={`min-h-[44px] px-2.5 py-1 rounded-lg border font-medium ${
                                item.important
                                  ? 'bg-[var(--q2-bg)] border-[var(--q2-border)] text-[var(--q2-ink)]'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                              }`}
                            >
                              Matters: {item.important ? 'Yes' : 'No'}
                            </button>
                            <span className="text-[var(--ink-muted)] ml-auto tabular-nums">
                              {item.estimateMin}m
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setCandidates(null)}
                      className="px-4 py-3 rounded-full border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] min-h-[44px]"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCandidates}
                      className="flex-1 py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 min-h-[44px]"
                    >
                      <Check size={16} />
                      Save all
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
