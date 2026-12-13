import { useRef, useState } from 'react';
import { Check, Mic, MicOff, Plus, Sparkles, X } from 'lucide-react';
import { parseTasksAiApi } from '../lib/apiClient';
import { computeQuadrant, isDueWithin48Hours, QUADRANT_META } from '../lib/rewindLogic';
import { ParsedTaskCandidate } from '../types/rewind';

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<{ [index: number]: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface GlobalQuickAddBarProps {
  onCreateTasks: (
    items: {
      title: string;
      notes: string;
      urgent: boolean;
      important: boolean;
      dueAt: string | null;
      estimateMin: number;
    }[]
  ) => void;
  onOpenDetailedModal: () => void;
}

export function GlobalQuickAddBar({
  onCreateTasks,
  onOpenDetailedModal,
}: GlobalQuickAddBarProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [candidates, setCandidates] = useState<ParsedTaskCandidate[] | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const handleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setNotice('Voice input requires Chrome or Edge. Type your tasks instead.');
      return;
    }
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript ?? '';
      if (text) setInput((prev) => (prev ? `${prev}, ${text}` : text));
    };
    rec.onerror = () => {
      setListening(false);
      setNotice('Could not capture voice audio.');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setNotice('');
    setListening(true);
    rec.start();
  };

  const handleFastSplitOrAdd = async (useAi: boolean) => {
    const trimmed = input.trim();
    if (trimmed.length < 2) {
      onOpenDetailedModal();
      return;
    }

    if (!useAi) {
      const parts = trimmed
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      setCandidates(
        parts.map((title) => ({
          title: title.slice(0, 200),
          urgent: /\b(today|tonight|asap|urgent|now)\b/i.test(title),
          important: !/\b(clean|scroll|meme|random)\b/i.test(title),
          dueAt: null,
          estimateMin: 25,
          notes: '',
        }))
      );
      setNotice('');
      return;
    }

    setLoading(true);
    setNotice('');
    try {
      const data = await parseTasksAiApi(trimmed, new Date().toISOString());
      setCandidates(data.tasks);
    } catch {
      // Graceful offline/AI-off fallback: split locally for confirmation
      const parts = trimmed
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      setCandidates(
        parts.map((title) => ({
          title: title.slice(0, 200),
          urgent: /\b(today|tonight|asap|urgent|now)\b/i.test(title),
          important: true,
          dueAt: null,
          estimateMin: 25,
          notes: '',
        }))
      );
      setNotice('AI unavailable. Check below to save.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = () => {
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
    setCandidates(null);
    setInput('');
    setNotice('');
  };

  return (
    <div className="mb-4 sm:mb-5 bento-panel p-2.5 sm:p-3 space-y-2.5 print:hidden">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleFastSplitOrAdd(false);
        }}
        className="flex flex-wrap sm:flex-nowrap items-center gap-2"
      >
        <div className="relative flex-1 basis-full sm:basis-auto min-w-0">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Global quick-add bar"
            placeholder='Add task or split with commas (N)'
            className="w-full pl-3.5 pr-12 py-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--brand-primary)] min-h-[44px]"
          />
          <button
            type="button"
            onClick={handleVoice}
            title={listening ? 'Stop voice' : 'Voice add'}
            aria-label={listening ? 'Stop voice capture' : 'Voice quick add'}
            className={`absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-[12px] flex items-center justify-center ${
              listening
                ? 'bg-red-600 text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {listening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-2 shrink-0">
          <button
            type="submit"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-4 py-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] min-h-[44px] transition-colors"
          >
            <Plus size={14} />
            Add
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleFastSplitOrAdd(true)}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-4 py-2 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px] transition-colors"
          >
            <Sparkles size={13} />
            {loading ? 'Splitting...' : 'AI Split'}
          </button>
        </div>
      </form>

      {notice && <p className="text-xs text-[var(--ink-secondary)] px-1">{notice}</p>}

      {candidates && candidates.length > 0 && (
        <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--ink-primary)]">
              Save tasks ({candidates.length})
            </span>
            <button
              type="button"
              onClick={() => setCandidates(null)}
              aria-label="Cancel quick add preview"
              className="min-h-[44px] px-2 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1"
            >
              <X size={13} />
              Cancel
            </button>
          </div>
          <div className="space-y-2">
            {candidates.map((item, idx) => {
              const q = computeQuadrant(item.urgent, item.important);
              return (
                <div
                  key={`${item.title}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg px-3 py-2"
                >
                  <span className="text-xs font-semibold text-[var(--ink-primary)] flex-1 min-w-0 break-words">
                    {item.title}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setCandidates((prev) =>
                          prev
                            ? prev.map((c, i) => (i === idx ? { ...c, urgent: !c.urgent } : c))
                            : null
                        )
                      }
                      className={`min-h-[44px] px-2.5 py-1 rounded border font-semibold ${
                        item.urgent
                          ? 'bg-[var(--q1-bg)] border-[var(--q1-border)] text-[var(--q1-ink)]'
                          : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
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
                      className={`min-h-[44px] px-2.5 py-1 rounded border font-semibold ${
                        item.important
                          ? 'bg-[var(--q2-bg)] border-[var(--q2-border)] text-[var(--q2-ink)]'
                          : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                      }`}
                    >
                      Matters: {item.important ? 'Yes' : 'No'}
                    </button>
                    <span className="px-2 py-1 rounded bg-[var(--bg-subtle)] font-bold">
                      {QUADRANT_META[q].label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
            >
              <Check size={14} aria-hidden="true" />
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
