import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  ListPlus,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { StatBar } from '../components/StatBar';
import {
  createSyllabusSubjectApi,
  createSyllabusTopicsApi,
  createSyllabusUnitApi,
  deleteSyllabusSubjectApi,
  deleteSyllabusTopicApi,
  deleteSyllabusUnitApi,
  fetchSyllabusApi,
  SyllabusPayload,
  updateSyllabusSubjectApi,
  updateSyllabusTopicApi,
} from '../lib/apiClient';
import {
  computeExamPace,
  computeSyllabusProgress,
  getDateKeyInTimezone,
  parseSyllabusTopicLines,
} from '../lib/rewindLogic';
import { Quadrant, SyllabusTopicStatus } from '../types/rewind';

interface SyllabusPageProps {
  userId: string | null;
  timezone: string;
  onAddTopicToTasks: (input: {
    title: string;
    notes: string;
    quadrant: Extract<Quadrant, 'Q1' | 'Q2'>;
  }) => Promise<void>;
}

const STATUS_META: {
  value: SyllabusTopicStatus;
  label: string;
  pillClass: string;
}[] = [
  {
    value: 'not_started',
    label: 'Not started',
    pillClass: 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]',
  },
  {
    value: 'learning',
    label: 'Learning',
    pillClass: 'bg-[var(--q2-bg)] text-[var(--q2-ink)] border-[var(--q2-border)]',
  },
  {
    value: 'done',
    label: 'Done',
    pillClass: 'bg-[var(--mint-bg)] text-[var(--mint-ink)] border-[var(--mint-border)]',
  },
  {
    value: 'revise',
    label: 'Revise',
    pillClass: 'bg-[var(--q3-bg)] text-[var(--q3-ink)] border-[var(--q3-border)]',
  },
];

export function SyllabusPage({ userId, timezone, onAddTopicToTasks }: SyllabusPageProps) {
  const queryClient = useQueryClient();
  const syllabusKey = ['syllabus', userId] as const;

  const syllabusQuery = useQuery<SyllabusPayload>({
    queryKey: syllabusKey,
    queryFn: fetchSyllabusApi,
    enabled: Boolean(userId),
    staleTime: 20_000,
  });

  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [newSubjectTitle, setNewSubjectTitle] = useState('');
  const [newExamDate, setNewExamDate] = useState('');
  const [showAddSubject, setShowAddSubject] = useState(false);

  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [newUnitTopicsText, setNewUnitTopicsText] = useState('');
  const [showAddUnit, setShowAddUnit] = useState(false);

  const [openUnitPasteId, setOpenUnitPasteId] = useState<string | null>(null);
  const [unitTopicDrafts, setUnitTopicDrafts] = useState<Record<string, string>>({});
  const [collapsedUnits, setCollapsedUnits] = useState<Record<string, boolean>>({});
  const [taskMenuTopicId, setTaskMenuTopicId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const invalidate = () => queryClient.invalidateQueries({ queryKey: syllabusKey });

  const createSubjectMut = useMutation({
    mutationFn: createSyllabusSubjectApi,
    onSuccess: (res) => {
      setNewSubjectTitle('');
      setNewExamDate('');
      setShowAddSubject(false);
      setSelectedSubjectId(res.subject.id);
      setFormError('');
      void invalidate();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to save subject.'),
  });

  const updateSubjectMut = useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: { title?: string; examDate?: string | null } }) =>
      updateSyllabusSubjectApi(id, updates),
    onSuccess: () => void invalidate(),
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to update subject.'),
  });

  const deleteSubjectMut = useMutation({
    mutationFn: deleteSyllabusSubjectApi,
    onSuccess: (_res, deletedId) => {
      if (selectedSubjectId === deletedId) setSelectedSubjectId(null);
      void invalidate();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to delete subject.'),
  });

  const createUnitMut = useMutation({
    mutationFn: createSyllabusUnitApi,
    onSuccess: () => {
      setNewUnitTitle('');
      setNewUnitTopicsText('');
      setShowAddUnit(false);
      setFormError('');
      void invalidate();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to add unit.'),
  });

  const deleteUnitMut = useMutation({
    mutationFn: deleteSyllabusUnitApi,
    onSuccess: () => void invalidate(),
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to delete unit.'),
  });

  const addTopicsMut = useMutation({
    mutationFn: createSyllabusTopicsApi,
    onSuccess: (_res, vars) => {
      setUnitTopicDrafts((prev) => ({ ...prev, [vars.unitId]: '' }));
      setOpenUnitPasteId(null);
      setFormError('');
      void invalidate();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to add topics.'),
  });

  const updateTopicMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: SyllabusTopicStatus }) =>
      updateSyllabusTopicApi(id, { status }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: syllabusKey });
      const prev = queryClient.getQueryData<SyllabusPayload>(syllabusKey);
      if (prev) {
        queryClient.setQueryData<SyllabusPayload>(syllabusKey, {
          ...prev,
          topics: prev.topics.map((t) => (t.id === id ? { ...t, status } : t)),
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(syllabusKey, ctx.prev);
      setFormError(err instanceof Error ? err.message : 'Unable to update status.');
    },
    onSettled: () => void invalidate(),
  });

  const deleteTopicMut = useMutation({
    mutationFn: deleteSyllabusTopicApi,
    onSuccess: () => void invalidate(),
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to delete topic.'),
  });

  const subjects = syllabusQuery.data?.subjects ?? [];
  const units = syllabusQuery.data?.units ?? [];
  const topics = syllabusQuery.data?.topics ?? [];

  const activeSubject = useMemo(() => {
    if (subjects.length === 0) return null;
    return subjects.find((s) => s.id === selectedSubjectId) ?? subjects[0];
  }, [subjects, selectedSubjectId]);

  const subjectUnits = useMemo(
    () => (activeSubject ? units.filter((u) => u.subjectId === activeSubject.id) : []),
    [units, activeSubject]
  );

  const subjectTopics = useMemo(
    () => (activeSubject ? topics.filter((t) => t.subjectId === activeSubject.id) : []),
    [topics, activeSubject]
  );

  const todayKey = getDateKeyInTimezone(new Date(), timezone || 'UTC');
  const subjectStats = computeSyllabusProgress(subjectTopics);
  const examPace = activeSubject
    ? computeExamPace(
        activeSubject.examDate,
        subjectStats.total - subjectStats.done,
        todayKey
      )
    : null;

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newSubjectTitle.trim();
    if (!title) {
      setFormError('Enter a subject name.');
      return;
    }
    createSubjectMut.mutate({
      title,
      examDate: newExamDate || null,
    });
  };

  const handleCreateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const title = newUnitTitle.trim();
    if (!title) {
      setFormError('Enter a unit name.');
      return;
    }
    const parsedTopics = parseSyllabusTopicLines(newUnitTopicsText);
    createUnitMut.mutate({
      subjectId: activeSubject.id,
      title,
      topics: parsedTopics,
    });
  };

  const handleAddTopics = (unitId: string) => {
    const raw = unitTopicDrafts[unitId] ?? '';
    const titles = parseSyllabusTopicLines(raw);
    if (titles.length === 0) {
      setFormError('Paste or type at least one topic.');
      return;
    }
    addTopicsMut.mutate({ unitId, titles });
  };

  if (syllabusQuery.isLoading) {
    return (
      <div className="bento-panel p-6 space-y-4" aria-busy="true">
        <div className="h-7 w-40 rounded-lg bg-[var(--bg-subtle)] animate-pulse" />
        <div className="h-24 rounded-[18px] bg-[var(--bg-subtle)] animate-pulse" />
        <div className="h-36 rounded-[18px] bg-[var(--bg-subtle)] animate-pulse" />
      </div>
    );
  }

  if (syllabusQuery.isError) {
    return (
      <div className="bento-panel p-6 text-center space-y-3">
        <AlertCircle size={24} className="mx-auto text-[var(--q1-accent)]" aria-hidden="true" />
        <p className="text-sm font-semibold text-[var(--ink-primary)]">Could not load syllabus.</p>
        <button
          type="button"
          onClick={() => void syllabusQuery.refetch()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
        >
          <RefreshCw size={14} aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Subject Switcher */}
      <section className="bento-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen size={20} className="text-[var(--brand-accent-ink)] shrink-0" aria-hidden="true" />
            <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Syllabus</h1>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowAddSubject((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
          >
            <Plus size={14} aria-hidden="true" />
            New subject
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-xl bg-[var(--q1-bg)] border border-[var(--q1-border)] text-[var(--q1-ink)] px-3.5 py-2.5 text-xs font-medium"
          >
            {formError}
          </div>
        )}

        {(showAddSubject || subjects.length === 0) && (
          <form
            onSubmit={handleCreateSubject}
            className="rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-6">
              <label htmlFor="syllabus-subject-title" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Subject
              </label>
              <input
                id="syllabus-subject-title"
                type="text"
                value={newSubjectTitle}
                onChange={(e) => setNewSubjectTitle(e.target.value)}
                placeholder="Data Structures & Algorithms"
                maxLength={140}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="syllabus-subject-exam" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Exam date
              </label>
              <input
                id="syllabus-subject-exam"
                type="date"
                value={newExamDate}
                onChange={(e) => setNewExamDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
              />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <button
                type="submit"
                disabled={createSubjectMut.isPending}
                className="w-full min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-xs font-semibold"
              >
                {createSubjectMut.isPending ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        )}

        {subjects.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {subjects.map((sub) => {
              const selected = activeSubject?.id === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold transition-colors max-w-full truncate ${
                    selected
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                      : 'bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {sub.title}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {subjects.length === 0 ? (
        <section className="bento-panel p-8 text-center space-y-2">
          <p className="text-sm font-bold text-[var(--ink-primary)]">No subjects yet.</p>
          <p className="text-xs text-[var(--ink-muted)]">Add your first subject and exam date above.</p>
        </section>
      ) : activeSubject ? (
        <>
          {/* Active Subject Summary + Exam Pace */}
          <section className="bento-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-lg font-bold text-[var(--ink-primary)] break-words">
                  {activeSubject.title}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)] tabular-nums">
                  <span>{subjectStats.done}/{subjectStats.total} done</span>
                  {subjectStats.learning > 0 && <span>· {subjectStats.learning} learning</span>}
                  {subjectStats.revise > 0 && <span>· {subjectStats.revise} revise</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] rounded-xl px-2.5 min-h-[44px]">
                  <Calendar size={14} aria-hidden="true" />
                  <span className="sr-only">Exam date</span>
                  <input
                    type="date"
                    aria-label="Exam date"
                    value={activeSubject.examDate ?? ''}
                    onChange={(e) =>
                      updateSubjectMut.mutate({
                        id: activeSubject.id,
                        updates: { examDate: e.target.value || null },
                      })
                    }
                    className="bg-transparent text-xs font-semibold text-[var(--ink-primary)] focus:outline-none min-h-[36px]"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => deleteSubjectMut.mutate(activeSubject.id)}
                  aria-label={`Delete ${activeSubject.title}`}
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-red-600 flex items-center justify-center"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-7">
                <StatBar
                  label="Progress"
                  valueText={`${subjectStats.percent}% (${subjectStats.done}/${subjectStats.total})`}
                  percentage={subjectStats.percent}
                />
              </div>
              <div className="md:col-span-5 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] px-4 py-3 text-xs tabular-nums">
                {examPace?.status === 'upcoming' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--ink-primary)]">
                      {examPace.daysLeft}d left
                    </span>
                    <span className="font-semibold text-[var(--brand-accent-ink)]">
                      {examPace.topicsPerDay} topics/day
                    </span>
                  </div>
                )}
                {examPace?.status === 'today' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--q1-ink)]">Exam today</span>
                    <span className="font-semibold text-[var(--ink-secondary)]">
                      {examPace.topicsPerDay} left
                    </span>
                  </div>
                )}
                {examPace?.status === 'passed' && (
                  <span className="font-semibold text-[var(--ink-muted)]">Exam date passed</span>
                )}
                {examPace?.status === 'no_date' && (
                  <span className="text-[var(--ink-muted)]">Set exam date for daily pace</span>
                )}
              </div>
            </div>

            {/* Add Unit Trigger / Form */}
            <div className="pt-1 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                {subjectUnits.length} {subjectUnits.length === 1 ? 'unit' : 'units'}
              </span>
              <button
                type="button"
                onClick={() => setShowAddUnit((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] text-xs font-semibold min-h-[44px]"
              >
                <Plus size={14} aria-hidden="true" />
                Add unit
              </button>
            </div>

            {showAddUnit && (
              <form
                onSubmit={handleCreateUnit}
                className="rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 space-y-3"
              >
                <div>
                  <label htmlFor="syllabus-unit-title" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    Unit
                  </label>
                  <input
                    id="syllabus-unit-title"
                    type="text"
                    value={newUnitTitle}
                    onChange={(e) => setNewUnitTitle(e.target.value)}
                    placeholder="Unit 1: Trees & Graphs"
                    maxLength={140}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="syllabus-unit-topics" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    Topics (one per line)
                  </label>
                  <textarea
                    id="syllabus-unit-topics"
                    rows={4}
                    value={newUnitTopicsText}
                    onChange={(e) => setNewUnitTopicsText(e.target.value)}
                    placeholder={'Binary Search Trees\nAVL Rotations\nDijkstra Algorithm'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddUnit(false)}
                    className="min-h-[44px] px-4 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createUnitMut.isPending}
                    className="min-h-[44px] px-5 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold"
                  >
                    {createUnitMut.isPending ? 'Saving...' : 'Save unit'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Units & Topics List */}
          {subjectUnits.length === 0 ? (
            <section className="bento-panel p-8 text-center space-y-2">
              <p className="text-sm font-bold text-[var(--ink-primary)]">No units yet.</p>
              <p className="text-xs text-[var(--ink-muted)]">Add a unit and paste topics one per line.</p>
            </section>
          ) : (
            <div className="space-y-4">
              {subjectUnits.map((unit) => {
                const unitTopics = subjectTopics.filter((t) => t.unitId === unit.id);
                const unitStats = computeSyllabusProgress(unitTopics);
                const collapsed = Boolean(collapsedUnits[unit.id]);
                const pasteOpen = openUnitPasteId === unit.id;

                return (
                  <section key={unit.id} className="bento-panel p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedUnits((prev) => ({ ...prev, [unit.id]: !prev[unit.id] }))
                        }
                        className="flex items-center gap-2 min-w-0 flex-1 text-left min-h-[44px]"
                      >
                        {collapsed ? (
                          <ChevronDown size={16} className="shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                        ) : (
                          <ChevronUp size={16} className="shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                        )}
                        <h3 className="text-base font-bold text-[var(--ink-primary)] truncate">
                          {unit.title}
                        </h3>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setOpenUnitPasteId(pasteOpen ? null : unit.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-primary)] min-h-[44px]"
                        >
                          <ListPlus size={14} aria-hidden="true" />
                          Add topics
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteUnitMut.mutate(unit.id)}
                          aria-label={`Delete unit ${unit.title}`}
                          className="min-w-[44px] min-h-[44px] rounded-xl text-[var(--ink-muted)] hover:text-red-600 flex items-center justify-center"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <StatBar
                      label="Unit"
                      valueText={`${unitStats.done}/${unitStats.total} (${unitStats.percent}%)`}
                      percentage={unitStats.percent}
                    />

                    {pasteOpen && (
                      <div className="rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-3.5 space-y-2.5">
                        <label
                          htmlFor={`paste-topics-${unit.id}`}
                          className="block text-xs font-semibold text-[var(--ink-secondary)]"
                        >
                          Paste or type (one topic per line)
                        </label>
                        <textarea
                          id={`paste-topics-${unit.id}`}
                          rows={3}
                          value={unitTopicDrafts[unit.id] ?? ''}
                          onChange={(e) =>
                            setUnitTopicDrafts((prev) => ({ ...prev, [unit.id]: e.target.value }))
                          }
                          placeholder={'Topic A\nTopic B'}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setOpenUnitPasteId(null)}
                            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={addTopicsMut.isPending}
                            onClick={() => handleAddTopics(unit.id)}
                            className="min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}

                    {!collapsed && (
                      unitTopics.length === 0 ? (
                        <p className="text-xs text-[var(--ink-muted)] py-2">
                          No topics in this unit yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {unitTopics.map((topic) => {
                            const menuOpen = taskMenuTopicId === topic.id;
                            return (
                              <div
                                key={topic.id}
                                className="p-3 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-semibold text-[var(--ink-primary)] break-words">
                                    {topic.title}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <div className="flex flex-wrap gap-1" role="group" aria-label={`Status for ${topic.title}`}>
                                    {STATUS_META.map((st) => {
                                      const active = topic.status === st.value;
                                      return (
                                        <button
                                          key={st.value}
                                          type="button"
                                          onClick={() =>
                                            updateTopicMut.mutate({ id: topic.id, status: st.value })
                                          }
                                          className={`min-h-[44px] px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all ${
                                            active
                                              ? `${st.pillClass} ring-1 ring-[var(--brand-primary)]`
                                              : 'bg-[var(--bg-surface)] text-[var(--ink-muted)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)]'
                                          }`}
                                        >
                                          {st.label}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <div className="relative">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setTaskMenuTopicId(menuOpen ? null : topic.id)
                                      }
                                      className="min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] text-xs font-semibold"
                                    >
                                      Add to tasks
                                    </button>
                                    {menuOpen && (
                                      <div className="absolute right-0 top-12 z-[var(--z-dropdown)] w-44 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-lg p-1.5 space-y-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setTaskMenuTopicId(null);
                                            void onAddTopicToTasks({
                                              title: topic.title,
                                              notes: `${activeSubject.title} · ${unit.title}`,
                                              quadrant: 'Q1',
                                            });
                                          }}
                                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[var(--q1-ink)] hover:bg-[var(--q1-bg)] min-h-[44px]"
                                        >
                                          Do Now
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setTaskMenuTopicId(null);
                                            void onAddTopicToTasks({
                                              title: topic.title,
                                              notes: `${activeSubject.title} · ${unit.title}`,
                                              quadrant: 'Q2',
                                            });
                                          }}
                                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[var(--q2-ink)] hover:bg-[var(--q2-bg)] min-h-[44px]"
                                        >
                                          Schedule
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => deleteTopicMut.mutate(topic.id)}
                                    aria-label={`Delete topic ${topic.title}`}
                                    className="min-w-[44px] min-h-[44px] rounded-xl text-[var(--ink-muted)] hover:text-red-600 flex items-center justify-center"
                                  >
                                    <Trash2 size={14} aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
