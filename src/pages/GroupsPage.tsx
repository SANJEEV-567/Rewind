import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  HelpCircle,
  Link2,
  ListPlus,
  LogOut,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  StickyNote,
  Timer as TimerIcon,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StatBar } from '../components/StatBar';
import {
  createGroupHelpApi,
  createGroupHelpReplyApi,
  createGroupNoteApi,
  createGroupSubjectApi,
  createGroupTaskApi,
  createGroupTopicsApi,
  createGroupUnitApi,
  createStudyGroupApi,
  deleteGroupNoteApi,
  deleteGroupSubjectApi,
  deleteGroupTaskApi,
  deleteStudyGroupApi,
  fetchGroupWorkspaceApi,
  fetchStudyGroupsApi,
  GroupWorkspacePayload,
  joinStudyGroupApi,
  leaveStudyGroupApi,
  removeGroupMemberApi,
  resolveGroupHelpApi,
  toggleGroupTaskApi,
  toggleGroupTopicHelperApi,
  updateGroupTimerApi,
  updateGroupTopicProgressApi,
  updateStudyGroupApi,
} from '../lib/apiClient';
import {
  computeExamPace,
  computeSyllabusProgress,
  getDateKeyInTimezone,
  parseSyllabusTopicLines,
} from '../lib/rewindLogic';
import { getSupabaseBrowserClient } from '../lib/supabaseClient';
import { playPhaseChime } from '../lib/timerAlerts';
import { Quadrant, StudyGroup, SyllabusTopicStatus } from '../types/rewind';

interface GroupsPageProps {
  userId: string | null;
  timezone: string;
  initialJoinCode?: string | null;
  onConsumeJoinCode?: () => void;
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

function formatTimerClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function GroupsPage({
  userId,
  timezone,
  initialJoinCode,
  onConsumeJoinCode,
  onAddTopicToTasks,
}: GroupsPageProps) {
  const queryClient = useQueryClient();
  const groupsKey = ['groups', userId] as const;

  const groupsQuery = useQuery<{ groups: StudyGroup[] }>({
    queryKey: groupsKey,
    queryFn: fetchStudyGroupsApi,
    enabled: Boolean(userId),
    staleTime: 15_000,
  });

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'syllabus' | 'board' | 'timer'>('overview');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [nextSessionLocal, setNextSessionLocal] = useState('');
  const [inviteInput, setInviteInput] = useState(initialJoinCode || '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  // Shared syllabus state
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [subjectTitle, setSubjectTitle] = useState('');
  const [subjectExamDate, setSubjectExamDate] = useState('');
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [unitTitle, setUnitTitle] = useState('');
  const [unitTopicsText, setUnitTopicsText] = useState('');
  const [pasteUnitId, setPasteUnitId] = useState<string | null>(null);
  const [unitDrafts, setUnitDrafts] = useState<Record<string, string>>({});
  const [taskMenuTopicId, setTaskMenuTopicId] = useState<string | null>(null);

  // "I'm stuck" state
  const [stuckTopicId, setStuckTopicId] = useState<string | null>(null);
  const [stuckNote, setStuckNote] = useState('');
  const [helpReplies, setHelpReplies] = useState<Record<string, string>>({});

  // Board (shared tasks + notes/links)
  const [newGroupTaskTitle, setNewGroupTaskTitle] = useState('');
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [newNoteUrl, setNewNoteUrl] = useState('');

  // Synced group timer + optional sound
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const playedEndAtRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialJoinCode) {
      setInviteInput(initialJoinCode);
    }
  }, [initialJoinCode]);

  const groups = groupsQuery.data?.groups ?? [];
  const activeGroup = useMemo(() => {
    if (groups.length === 0) return null;
    return groups.find((g) => g.id === selectedGroupId) ?? groups[0];
  }, [groups, selectedGroupId]);

  const groupWsKey = ['group-workspace', activeGroup?.id ?? null] as const;

  const groupWsQuery = useQuery<GroupWorkspacePayload>({
    queryKey: groupWsKey,
    queryFn: () => fetchGroupWorkspaceApi(activeGroup!.id),
    enabled: Boolean(activeGroup?.id),
    staleTime: 5_000,
    refetchInterval: activeTab === 'timer' ? 5_000 : false,
  });

  // Live Realtime sync scoped strictly to active group
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const gid = activeGroup?.id;
    if (!supabase || !gid) return;

    const refreshGroup = () => {
      void queryClient.invalidateQueries({ queryKey: ['group-workspace', gid] });
    };

    let channel = supabase.channel(`rewind-group-${gid}`);
    for (const table of [
      'study_group_members',
      'group_syllabus_subjects',
      'group_syllabus_units',
      'group_syllabus_topics',
      'group_topic_progress',
      'group_tasks',
      'group_notes',
      'group_timer_state',
      'group_topic_help',
      'group_topic_help_replies',
      'group_topic_helpers',
      'group_activity',
    ]) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `group_id=eq.${gid}` },
        refreshGroup
      );
    }
    channel = channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'study_groups', filter: `id=eq.${gid}` },
        refreshGroup
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [activeGroup?.id, queryClient]);

  const timerState = groupWsQuery.data?.timer;

  // Tick local clock while group timer is running & ring optional chime once on natural end
  useEffect(() => {
    if (!timerState || timerState.status !== 'running' || !timerState.endAt) return;
    const endMs = Date.parse(timerState.endAt);
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (
        current >= endMs &&
        current - endMs < 10_000 &&
        playedEndAtRef.current !== timerState.endAt
      ) {
        playedEndAtRef.current = timerState.endAt;
        if (soundEnabled) {
          playPhaseChime(70);
        }
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [timerState, soundEnabled]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: groupsKey });
    if (activeGroup?.id) {
      void queryClient.invalidateQueries({ queryKey: ['group-workspace', activeGroup.id] });
    }
  };

  const createGroupMut = useMutation({
    mutationFn: createStudyGroupApi,
    onSuccess: (res) => {
      setGroupName('');
      setNextSessionLocal('');
      setShowCreateForm(false);
      setSelectedGroupId(res.group.id);
      setFormError('');
      void queryClient.invalidateQueries({ queryKey: groupsKey });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to create group.'),
  });

  const joinGroupMut = useMutation({
    mutationFn: joinStudyGroupApi,
    onSuccess: (res) => {
      setInviteInput('');
      setSelectedGroupId(res.group.id);
      setFormError('');
      onConsumeJoinCode?.();
      void queryClient.invalidateQueries({ queryKey: groupsKey });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to join group.'),
  });

  const updateGroupMut = useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: { name?: string; nextSessionAt?: string | null } }) =>
      updateStudyGroupApi(id, updates),
    onSuccess: () => invalidateAll(),
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to update group.'),
  });

  const leaveGroupMut = useMutation({
    mutationFn: leaveStudyGroupApi,
    onSuccess: (_res, id) => {
      if (selectedGroupId === id) setSelectedGroupId(null);
      void queryClient.invalidateQueries({ queryKey: groupsKey });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to leave group.'),
  });

  const deleteGroupMut = useMutation({
    mutationFn: deleteStudyGroupApi,
    onSuccess: (_res, id) => {
      if (selectedGroupId === id) setSelectedGroupId(null);
      void queryClient.invalidateQueries({ queryKey: groupsKey });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to delete group.'),
  });

  const createSubjectMut = useMutation({
    mutationFn: ({ gid, title, examDate }: { gid: string; title: string; examDate: string | null }) =>
      createGroupSubjectApi(gid, { title, examDate }),
    onSuccess: (res) => {
      setSubjectTitle('');
      setSubjectExamDate('');
      setShowAddSubject(false);
      setSelectedSubjectId(res.subject.id);
      invalidateAll();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to add subject.'),
  });

  const deleteSubjectMut = useMutation({
    mutationFn: ({ gid, subjectId }: { gid: string; subjectId: string }) =>
      deleteGroupSubjectApi(gid, subjectId),
    onSuccess: () => {
      setSelectedSubjectId(null);
      invalidateAll();
    },
  });

  const createUnitMut = useMutation({
    mutationFn: ({
      gid,
      subjectId,
      title,
      topics,
    }: {
      gid: string;
      subjectId: string;
      title: string;
      topics: string[];
    }) => createGroupUnitApi(gid, { subjectId, title, topics }),
    onSuccess: () => {
      setUnitTitle('');
      setUnitTopicsText('');
      setShowAddUnit(false);
      invalidateAll();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to add unit.'),
  });

  const addTopicsMut = useMutation({
    mutationFn: ({ gid, unitId, titles }: { gid: string; unitId: string; titles: string[] }) =>
      createGroupTopicsApi(gid, { unitId, titles }),
    onSuccess: (_res, vars) => {
      setUnitDrafts((prev) => ({ ...prev, [vars.unitId]: '' }));
      setPasteUnitId(null);
      invalidateAll();
    },
  });

  const progressMut = useMutation({
    mutationFn: ({
      gid,
      topicId,
      status,
    }: {
      gid: string;
      topicId: string;
      status: SyllabusTopicStatus;
    }) => updateGroupTopicProgressApi(gid, topicId, status),
    onMutate: async ({ gid, topicId, status }) => {
      if (!userId) return;
      const key = ['group-workspace', gid];
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<GroupWorkspacePayload>(key);
      if (prev) {
        const exists = prev.progress.some((p) => p.topicId === topicId && p.userId === userId);
        const nextProgress = exists
          ? prev.progress.map((p) =>
              p.topicId === topicId && p.userId === userId ? { ...p, status } : p
            )
          : [
              ...prev.progress,
              {
                id: `opt-${topicId}-${userId}`,
                groupId: gid,
                topicId,
                userId,
                status,
                updatedAt: new Date().toISOString(),
              },
            ];
        queryClient.setQueryData<GroupWorkspacePayload>(key, {
          ...prev,
          progress: nextProgress,
        });
      }
      return { prev, key };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev && ctx?.key) queryClient.setQueryData(ctx.key, ctx.prev);
      setFormError(err instanceof Error ? err.message : 'Unable to update progress.');
    },
    onSettled: () => invalidateAll(),
  });

  const addGroupTaskMut = useMutation({
    mutationFn: ({ gid, title }: { gid: string; title: string }) => createGroupTaskApi(gid, title),
    onSuccess: () => {
      setNewGroupTaskTitle('');
      invalidateAll();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to add group task.'),
  });

  const toggleGroupTaskMut = useMutation({
    mutationFn: ({ gid, taskId, done }: { gid: string; taskId: string; done: boolean }) =>
      toggleGroupTaskApi(gid, taskId, done),
    onSuccess: () => invalidateAll(),
  });

  const deleteGroupTaskMut = useMutation({
    mutationFn: ({ gid, taskId }: { gid: string; taskId: string }) =>
      deleteGroupTaskApi(gid, taskId),
    onSuccess: () => invalidateAll(),
  });

  const addNoteMut = useMutation({
    mutationFn: ({
      gid,
      title,
      body,
      linkUrl,
    }: {
      gid: string;
      title: string;
      body: string;
      linkUrl?: string | null;
    }) => createGroupNoteApi(gid, { title, body, linkUrl }),
    onSuccess: () => {
      setNewNoteTitle('');
      setNewNoteBody('');
      setNewNoteUrl('');
      setFormError('');
      invalidateAll();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to share note.'),
  });

  const deleteNoteMut = useMutation({
    mutationFn: ({ gid, noteId }: { gid: string; noteId: string }) =>
      deleteGroupNoteApi(gid, noteId),
    onSuccess: () => invalidateAll(),
  });

  const timerMut = useMutation({
    mutationFn: ({
      gid,
      payload,
    }: {
      gid: string;
      payload: {
        action: 'start' | 'pause' | 'resume' | 'reset' | 'setDuration';
        phase?: 'focus' | 'shortBreak';
        durationSec?: number;
      };
    }) => updateGroupTimerApi(gid, payload),
    onSuccess: (res, vars) => {
      queryClient.setQueryData<GroupWorkspacePayload>(['group-workspace', vars.gid], (prev) =>
        prev ? { ...prev, timer: res.timer } : prev
      );
      setNowMs(Date.now());
      void queryClient.invalidateQueries({ queryKey: ['group-workspace', vars.gid] });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to update timer.'),
  });

  const createHelpMut = useMutation({
    mutationFn: ({ gid, topicId, note }: { gid: string; topicId: string; note: string }) =>
      createGroupHelpApi(gid, { topicId, note }),
    onSuccess: () => {
      setStuckTopicId(null);
      setStuckNote('');
      invalidateAll();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to ask for help.'),
  });

  const replyHelpMut = useMutation({
    mutationFn: ({ gid, helpId, message }: { gid: string; helpId: string; message: string }) =>
      createGroupHelpReplyApi(gid, helpId, message),
    onSuccess: (_res, vars) => {
      setHelpReplies((prev) => ({ ...prev, [vars.helpId]: '' }));
      invalidateAll();
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to post reply.'),
  });

  const resolveHelpMut = useMutation({
    mutationFn: ({ gid, helpId, resolved }: { gid: string; helpId: string; resolved: boolean }) =>
      resolveGroupHelpApi(gid, helpId, resolved),
    onSuccess: () => invalidateAll(),
  });

  const removeMemberMut = useMutation({
    mutationFn: ({ gid, memberUserId }: { gid: string; memberUserId: string }) =>
      removeGroupMemberApi(gid, memberUserId),
    onSuccess: () => invalidateAll(),
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to remove member.'),
  });

  const toggleHelperMut = useMutation({
    mutationFn: ({ gid, topicId, canHelp }: { gid: string; topicId: string; canHelp: boolean }) =>
      toggleGroupTopicHelperApi(gid, topicId, canHelp),
    onSuccess: () => invalidateAll(),
    onError: (err) => setFormError(err instanceof Error ? err.message : 'Unable to update helper status.'),
  });

  const parseInviteCode = (raw: string): string => {
    const trimmed = raw.trim();
    const urlMatch = /[?&]join=([A-Za-z0-9]+)|\/join\/([A-Za-z0-9]+)/i.exec(trimmed);
    if (urlMatch) return (urlMatch[1] || urlMatch[2]).toUpperCase();
    return trimmed.toUpperCase();
  };

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setFormError('Could not copy. Copy manually.');
    }
  };

  const wsGroup = groupWsQuery.data?.group ?? activeGroup;
  const members = wsGroup?.members ?? [];
  const subjects = groupWsQuery.data?.subjects ?? [];
  const units = groupWsQuery.data?.units ?? [];
  const topics = groupWsQuery.data?.topics ?? [];
  const progress = groupWsQuery.data?.progress ?? [];
  const groupTasks = groupWsQuery.data?.tasks ?? [];
  const groupNotes = groupWsQuery.data?.notes ?? [];
  const helpRequests = groupWsQuery.data?.helpRequests ?? [];
  const topicHelpers = groupWsQuery.data?.topicHelpers ?? [];
  const activity = groupWsQuery.data?.activity ?? [];

  const displayTimerSec = useMemo(() => {
    if (!timerState) return 1500;
    if (timerState.status === 'running' && timerState.endAt) {
      return Math.max(0, Math.ceil((Date.parse(timerState.endAt) - nowMs) / 1000));
    }
    return timerState.remainingSec;
  }, [timerState, nowMs]);

  const myStatusByTopic = useMemo(() => {
    const map = new Map<string, SyllabusTopicStatus>();
    if (!userId) return map;
    for (const p of progress) {
      if (p.userId === userId) map.set(p.topicId, p.status);
    }
    return map;
  }, [progress, userId]);

  const memberStats = useMemo(() => {
    return members.map((member) => {
      const memberTopics = topics.map((t) => {
        const entry = progress.find((p) => p.topicId === t.id && p.userId === member.userId);
        return { status: (entry?.status ?? 'not_started') as SyllabusTopicStatus };
      });
      return {
        member,
        stats: computeSyllabusProgress(memberTopics),
      };
    });
  }, [members, topics, progress]);

  const overallPercent = useMemo(() => {
    if (memberStats.length === 0 || topics.length === 0) return 0;
    const sum = memberStats.reduce((acc, m) => acc + m.stats.percent, 0);
    return Math.round(sum / memberStats.length);
  }, [memberStats, topics.length]);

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

  const mySubjectStats = useMemo(() => {
    return computeSyllabusProgress(
      subjectTopics.map((t) => ({ status: myStatusByTopic.get(t.id) ?? 'not_started' }))
    );
  }, [subjectTopics, myStatusByTopic]);

  const todayKey = getDateKeyInTimezone(new Date(), timezone || 'UTC');
  const subjectExamPace = activeSubject
    ? computeExamPace(
        activeSubject.examDate,
        mySubjectStats.total - mySubjectStats.done,
        todayKey
      )
    : null;

  const openHelpRequests = helpRequests.filter((h) => !h.resolved);
  const isOwner = wsGroup?.myRole === 'owner';

  const overviewExamSubject = useMemo(() => {
    const withDate = subjects.filter((s) => Boolean(s.examDate));
    if (withDate.length === 0) return null;
    return [...withDate].sort((a, b) => (a.examDate || '').localeCompare(b.examDate || ''))[0];
  }, [subjects]);

  const overviewExamPace = useMemo(() => {
    if (!overviewExamSubject) return null;
    const subTopics = topics.filter((t) => t.subjectId === overviewExamSubject.id);
    const doneForMe = subTopics.filter((t) => myStatusByTopic.get(t.id) === 'done').length;
    return computeExamPace(overviewExamSubject.examDate, subTopics.length - doneForMe, todayKey);
  }, [overviewExamSubject, topics, myStatusByTopic, todayKey]);

  const reviseHotTopics = useMemo(() => {
    return topics
      .map((t) => {
        const count = members.filter(
          (m) => progress.find((p) => p.topicId === t.id && p.userId === m.userId)?.status === 'revise'
        ).length;
        return { topic: t, reviseCount: count };
      })
      .filter((item) => item.reviseCount >= 2)
      .sort((a, b) => b.reviseCount - a.reviseCount);
  }, [topics, members, progress]);

  if (groupsQuery.isLoading) {
    return (
      <div className="bento-panel p-6 space-y-4" aria-busy="true">
        <div className="h-7 w-40 rounded-lg bg-[var(--bg-subtle)] animate-pulse" />
        <div className="h-24 rounded-[18px] bg-[var(--bg-subtle)] animate-pulse" />
      </div>
    );
  }

  if (groupsQuery.isError) {
    return (
      <div className="bento-panel p-6 text-center space-y-3">
        <AlertCircle size={24} className="mx-auto text-[var(--q1-accent)]" aria-hidden="true" />
        <p className="text-sm font-semibold text-[var(--ink-primary)]">Could not load groups.</p>
        <button
          type="button"
          onClick={() => void groupsQuery.refetch()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
        >
          <RefreshCw size={14} aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }

  const inviteLink =
    activeGroup && typeof window !== 'undefined'
      ? `${window.location.origin}/groups?join=${activeGroup.inviteCode}`
      : activeGroup
        ? `/groups?join=${activeGroup.inviteCode}`
        : '';

  return (
    <div className="space-y-5">
      {/* Top Group Selector + Join / Create */}
      <section className="bento-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users size={20} className="text-[var(--brand-accent-ink)] shrink-0" aria-hidden="true" />
            <h1 className="fluid-h1 font-bold text-[var(--ink-primary)]">Groups</h1>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowCreateForm((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
          >
            <Plus size={14} aria-hidden="true" />
            New group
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = parseInviteCode(inviteInput);
            if (code.length < 4) {
              setFormError('Enter a valid invite code or link.');
              return;
            }
            joinGroupMut.mutate(code);
          }}
          className="rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 flex flex-col sm:flex-row gap-3 sm:items-end"
        >
          <div className="flex-1 min-w-0">
            <label htmlFor="group-invite-input" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
              Join by code or link
            </label>
            <input
              id="group-invite-input"
              type="text"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="ABCD1234 or invite link"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
            />
          </div>
          <button
            type="submit"
            disabled={joinGroupMut.isPending}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] text-xs font-semibold shrink-0"
          >
            <UserPlus size={14} aria-hidden="true" />
            {joinGroupMut.isPending ? 'Joining...' : 'Join'}
          </button>
        </form>

        {(showCreateForm || groups.length === 0) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = groupName.trim();
              if (!name) {
                setFormError('Enter a group name.');
                return;
              }
              const nextSessionAt = nextSessionLocal ? new Date(nextSessionLocal).toISOString() : null;
              createGroupMut.mutate({ name, nextSessionAt });
            }}
            className="rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-6">
              <label htmlFor="group-create-name" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Group name
              </label>
              <input
                id="group-create-name"
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="DBMS Midterm Prep"
                maxLength={120}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="group-create-session" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                Next session
              </label>
              <input
                id="group-create-session"
                type="datetime-local"
                value={nextSessionLocal}
                onChange={(e) => setNextSessionLocal(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={createGroupMut.isPending}
                className="w-full min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold"
              >
                {createGroupMut.isPending ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        )}

        {groups.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {groups.map((grp) => {
              const selected = activeGroup?.id === grp.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => {
                    setSelectedGroupId(grp.id);
                    setSelectedSubjectId(null);
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold transition-colors max-w-full truncate ${
                    selected
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                      : 'bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {grp.name}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {groups.length === 0 ? (
        <section className="bento-panel p-8 text-center space-y-2">
          <p className="text-sm font-bold text-[var(--ink-primary)]">No study groups yet.</p>
          <p className="text-xs text-[var(--ink-muted)]">Create a group or paste an invite code above.</p>
        </section>
      ) : activeGroup && wsGroup ? (
        <>
          {/* Group Header + Tabs */}
          <section className="bento-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-[var(--ink-primary)] break-words">
                    {wsGroup.name}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] capitalize">
                    {wsGroup.myRole || 'member'}
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                  Code: <span className="font-mono font-bold text-[var(--ink-primary)]">{wsGroup.inviteCode}</span>
                  {wsGroup.nextSessionAt
                    ? ` · Next: ${new Date(wsGroup.nextSessionAt).toLocaleString()}`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('code', wsGroup.inviteCode)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-primary)]"
                >
                  {copiedKey === 'code' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copiedKey === 'code' ? 'Copied' : 'Copy code'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('link', inviteLink)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] text-xs font-semibold"
                >
                  {copiedKey === 'link' ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
                  {copiedKey === 'link' ? 'Copied' : 'Copy link'}
                </button>
                {wsGroup.myRole === 'owner' ? (
                  <button
                    type="button"
                    onClick={() => deleteGroupMut.mutate(wsGroup.id)}
                    aria-label={`Delete group ${wsGroup.name}`}
                    className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-red-600 flex items-center justify-center"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => leaveGroupMut.mutate(wsGroup.id)}
                    className="inline-flex items-center gap-1 min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-red-600"
                  >
                    <LogOut size={14} aria-hidden="true" />
                    Leave
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3" role="tablist">
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'syllabus', label: 'Syllabus' },
                  { id: 'board', label: 'Board' },
                  { id: 'timer', label: 'Timer' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold ${
                    activeTab === tab.id
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </section>

          {groupWsQuery.isLoading ? (
            <div className="bento-panel p-6 space-y-3" aria-busy="true">
              <div className="h-20 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
              <div className="h-28 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
            </div>
          ) : groupWsQuery.isError ? (
            <div className="bento-panel p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-[var(--ink-primary)]">Could not load group.</p>
              <button
                type="button"
                onClick={() => void groupWsQuery.refetch()}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold"
              >
                Try again
              </button>
            </div>
          ) : activeTab === 'overview' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <section className="lg:col-span-7 bento-panel p-5 sm:p-6 space-y-4">
                <h3 className="text-base font-bold text-[var(--ink-primary)]">Group progress</h3>
                <StatBar
                  label="Overall"
                  valueText={`${overallPercent}% (${topics.length} topics)`}
                  percentage={overallPercent}
                />

                <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                    Members ({members.length})
                  </h4>
                  {memberStats.map(({ member, stats }) => (
                    <div
                      key={member.id}
                      className="p-3.5 rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--ink-primary)] truncate">
                          {member.displayName}
                          {member.userId === userId ? ' (You)' : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]">
                            {member.role === 'owner' && (
                              <Crown size={11} className="text-[var(--q3-accent)]" aria-hidden="true" />
                            )}
                            {member.role === 'owner' ? 'Owner' : 'Member'}
                          </span>
                          {isOwner && member.userId !== userId && member.role !== 'owner' && (
                            <button
                              type="button"
                              onClick={() =>
                                removeMemberMut.mutate({ gid: wsGroup.id, memberUserId: member.userId })
                              }
                              aria-label={`Remove ${member.displayName}`}
                              title="Remove member"
                              className="min-w-[36px] min-h-[36px] rounded-xl text-[var(--ink-muted)] hover:text-red-600 flex items-center justify-center"
                            >
                              <UserMinus size={14} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                      <StatBar
                        label="Syllabus"
                        valueText={`${stats.done}/${stats.total} (${stats.percent}%)`}
                        percentage={stats.percent}
                      />
                    </div>
                  ))}
                </div>
              </section>

              <aside className="lg:col-span-5 space-y-5">
                <section className="bento-panel p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Calendar size={16} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
                    <h3 className="text-base font-bold text-[var(--ink-primary)]">Exam &amp; session</h3>
                  </div>
                  {overviewExamSubject && overviewExamPace ? (
                    <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-xs space-y-0.5 tabular-nums">
                      <p className="font-bold text-[var(--ink-primary)] truncate">
                        {overviewExamSubject.title}
                      </p>
                      <p className="text-[var(--brand-accent-ink)] font-semibold">
                        {overviewExamPace.status === 'upcoming'
                          ? `${overviewExamPace.daysLeft}d left · ${overviewExamPace.topicsPerDay} topics/day`
                          : overviewExamPace.status === 'today'
                            ? `Exam today · ${overviewExamPace.topicsPerDay} left`
                            : 'Exam date passed'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--ink-muted)]">No exam date set yet.</p>
                  )}
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Next session:{' '}
                    {wsGroup.nextSessionAt
                      ? new Date(wsGroup.nextSessionAt).toLocaleString()
                      : 'Not scheduled'}
                  </p>
                  {isOwner && (
                    <input
                      type="datetime-local"
                      aria-label="Next session"
                      defaultValue={
                        wsGroup.nextSessionAt
                          ? new Date(wsGroup.nextSessionAt).toISOString().slice(0, 16)
                          : ''
                      }
                      onBlur={(e) => {
                        const val = e.target.value ? new Date(e.target.value).toISOString() : null;
                        updateGroupMut.mutate({ id: wsGroup.id, updates: { nextSessionAt: val } });
                      }}
                      className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-primary)]"
                    />
                  )}
                </section>

                {reviseHotTopics.length > 0 && (
                  <section className="bento-panel p-5 space-y-2.5 border-[var(--q3-border)]">
                    <h3 className="text-base font-bold text-[var(--q3-ink)]">Needs revise</h3>
                    <div className="space-y-1.5">
                      {reviseHotTopics.slice(0, 5).map(({ topic, reviseCount }) => (
                        <div
                          key={topic.id}
                          className="px-3 py-2 rounded-xl bg-[var(--q3-bg)] border border-[var(--q3-border)] flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-semibold text-[var(--ink-primary)] truncate">
                            {topic.title}
                          </span>
                          <span className="font-bold text-[var(--q3-ink)] shrink-0 tabular-nums">
                            {reviseCount} revise
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Open "I'm stuck" pings */}
                <section className="bento-panel p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HelpCircle size={16} className="text-[var(--q3-accent)]" aria-hidden="true" />
                      <h3 className="text-base font-bold text-[var(--ink-primary)]">Help needed</h3>
                    </div>
                    <span className="text-xs font-bold tabular-nums text-[var(--ink-muted)]">
                      {openHelpRequests.length}
                    </span>
                  </div>
                  {openHelpRequests.length === 0 ? (
                    <p className="text-xs text-[var(--ink-muted)]">No open help requests.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {openHelpRequests.map((req) => {
                        const topic = topics.find((t) => t.id === req.topicId);
                        return (
                          <div
                            key={req.id}
                            className="p-3 rounded-[14px] bg-[var(--q3-bg)] border border-[var(--q3-border)] space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[var(--q3-ink)]">
                                  {req.requesterName} · {topic?.title || 'Topic'}
                                </p>
                                {req.note && (
                                  <p className="text-xs text-[var(--ink-primary)] mt-0.5 break-words">
                                    {req.note}
                                  </p>
                                )}
                              </div>
                              {(req.userId === userId || wsGroup.myRole === 'owner') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    resolveHelpMut.mutate({
                                      gid: wsGroup.id,
                                      helpId: req.id,
                                      resolved: true,
                                    })
                                  }
                                  className="min-h-[36px] px-2.5 rounded-full bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--ink-primary)]"
                                >
                                  Resolve
                                </button>
                              )}
                            </div>

                            {(req.replies ?? []).map((rep) => (
                              <div
                                key={rep.id}
                                className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] text-xs text-[var(--ink-primary)]"
                              >
                                <span className="font-bold">{rep.authorName}: </span>
                                {rep.message}
                              </div>
                            ))}

                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                aria-label={`Offer help to ${req.requesterName}`}
                                value={helpReplies[req.id] ?? ''}
                                onChange={(e) =>
                                  setHelpReplies((prev) => ({ ...prev, [req.id]: e.target.value }))
                                }
                                placeholder="Offer help or tip..."
                                className="flex-1 min-w-0 min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--ink-primary)]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const msg = (helpReplies[req.id] ?? '').trim();
                                  if (msg) {
                                    replyHelpMut.mutate({
                                      gid: wsGroup.id,
                                      helpId: req.id,
                                      message: msg,
                                    });
                                  }
                                }}
                                className="min-h-[44px] px-3.5 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold shrink-0"
                              >
                                Reply
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Recent Activity */}
                <section className="bento-panel p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Activity size={16} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
                    <h3 className="text-base font-bold text-[var(--ink-primary)]">Recent activity</h3>
                  </div>
                  {activity.length === 0 ? (
                    <p className="text-xs text-[var(--ink-muted)]">Activity appears as teammates study.</p>
                  ) : (
                    <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {activity.slice(0, 10).map((item) => (
                        <li
                          key={item.id}
                          className="text-xs text-[var(--ink-secondary)] border-b border-[var(--border-hairline)] pb-1.5 last:border-b-0"
                        >
                          <span className="text-[var(--ink-primary)] font-medium">{item.summary}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </aside>
            </div>
          ) : activeTab === 'syllabus' ? (
            /* Shared Syllabus Tab */
            <div className="space-y-4">
              <section className="bento-panel p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <BookOpen size={18} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
                    <h3 className="text-base font-bold text-[var(--ink-primary)]">Shared syllabus</h3>
                  </div>
                  {isOwner ? (
                    <button
                      type="button"
                      onClick={() => setShowAddSubject((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
                    >
                      <Plus size={14} aria-hidden="true" />
                      New subject
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-[var(--ink-muted)] px-2.5 py-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
                      Owner edits syllabus
                    </span>
                  )}
                </div>

                {!isOwner && subjects.length === 0 && (
                  <p className="text-xs text-[var(--ink-muted)] py-2">
                    No shared syllabus yet. Wait for the owner to add subjects.
                  </p>
                )}

                {isOwner && (showAddSubject || subjects.length === 0) && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const title = subjectTitle.trim();
                      if (!title) {
                        setFormError('Enter a subject name.');
                        return;
                      }
                      createSubjectMut.mutate({
                        gid: wsGroup.id,
                        title,
                        examDate: subjectExamDate || null,
                      });
                    }}
                    className="rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                  >
                    <div className="sm:col-span-6">
                      <label htmlFor="grp-sub-title" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                        Subject
                      </label>
                      <input
                        id="grp-sub-title"
                        type="text"
                        value={subjectTitle}
                        onChange={(e) => setSubjectTitle(e.target.value)}
                        placeholder="Operating Systems"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label htmlFor="grp-sub-exam" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                        Exam date
                      </label>
                      <input
                        id="grp-sub-exam"
                        type="date"
                        value={subjectExamDate}
                        onChange={(e) => setSubjectExamDate(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={createSubjectMut.isPending}
                        className="w-full min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                )}

                {subjects.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {subjects.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSelectedSubjectId(sub.id)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold ${
                          activeSubject?.id === sub.id
                            ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                            : 'bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {sub.title}
                      </button>
                    ))}
                  </div>
                )}

                {activeSubject && (
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-base font-bold text-[var(--ink-primary)]">
                          {activeSubject.title}
                        </h4>
                        <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                          {subjectExamPace?.status === 'upcoming'
                            ? `${subjectExamPace.daysLeft}d left · ${subjectExamPace.topicsPerDay} topics/day`
                            : 'Track your own status independently'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {isOwner && (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowAddUnit((p) => !p)}
                              className="inline-flex items-center gap-1 min-h-[44px] px-3.5 py-1.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] text-xs font-semibold"
                            >
                              <Plus size={14} aria-hidden="true" />
                              Add unit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                deleteSubjectMut.mutate({ gid: wsGroup.id, subjectId: activeSubject.id })
                              }
                              aria-label={`Delete subject ${activeSubject.title}`}
                              className="min-w-[44px] min-h-[44px] rounded-xl text-[var(--ink-muted)] hover:text-red-600 flex items-center justify-center"
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <StatBar
                      label="Your progress"
                      valueText={`${mySubjectStats.done}/${mySubjectStats.total} (${mySubjectStats.percent}%)`}
                      percentage={mySubjectStats.percent}
                    />

                    {showAddUnit && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const title = unitTitle.trim();
                          if (!title) {
                            setFormError('Enter a unit name.');
                            return;
                          }
                          createUnitMut.mutate({
                            gid: wsGroup.id,
                            subjectId: activeSubject.id,
                            title,
                            topics: parseSyllabusTopicLines(unitTopicsText),
                          });
                        }}
                        className="rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 space-y-3"
                      >
                        <div>
                          <label htmlFor="grp-unit-title" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                            Unit
                          </label>
                          <input
                            id="grp-unit-title"
                            type="text"
                            value={unitTitle}
                            onChange={(e) => setUnitTitle(e.target.value)}
                            placeholder="Unit 1: Synchronization"
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                          />
                        </div>
                        <div>
                          <label htmlFor="grp-unit-topics" className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                            Topics (one per line)
                          </label>
                          <textarea
                            id="grp-unit-topics"
                            rows={3}
                            value={unitTopicsText}
                            onChange={(e) => setUnitTopicsText(e.target.value)}
                            placeholder={'Mutex Locks\nSemaphores\nDeadlocks'}
                            className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAddUnit(false)}
                            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)]"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold"
                          >
                            Save unit
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </section>

              {activeSubject && subjectUnits.map((unit) => {
                const uTopics = subjectTopics.filter((t) => t.unitId === unit.id);
                const myUStats = computeSyllabusProgress(
                  uTopics.map((t) => ({ status: myStatusByTopic.get(t.id) ?? 'not_started' }))
                );
                return (
                  <section key={unit.id} className="bento-panel p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-base font-bold text-[var(--ink-primary)] truncate">
                        {unit.title}
                      </h4>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => setPasteUnitId(pasteUnitId === unit.id ? null : unit.id)}
                          className="inline-flex items-center gap-1 min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-primary)]"
                        >
                          <ListPlus size={14} aria-hidden="true" />
                          Add topics
                        </button>
                      )}
                    </div>

                    <StatBar
                      label="Yours"
                      valueText={`${myUStats.done}/${myUStats.total} (${myUStats.percent}%)`}
                      percentage={myUStats.percent}
                    />

                    {pasteUnitId === unit.id && (
                      <div className="rounded-[14px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-3 space-y-2">
                        <textarea
                          rows={3}
                          value={unitDrafts[unit.id] ?? ''}
                          onChange={(e) =>
                            setUnitDrafts((prev) => ({ ...prev, [unit.id]: e.target.value }))
                          }
                          placeholder="One topic per line"
                          className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPasteUnitId(null)}
                            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const titles = parseSyllabusTopicLines(unitDrafts[unit.id] ?? '');
                              if (titles.length > 0) {
                                addTopicsMut.mutate({ gid: wsGroup.id, unitId: unit.id, titles });
                              }
                            }}
                            className="min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      {uTopics.map((topic) => {
                        const myStatus = myStatusByTopic.get(topic.id) ?? 'not_started';
                        const doneMembersCount = members.filter(
                          (m) =>
                            progress.find((p) => p.topicId === topic.id && p.userId === m.userId)?.status ===
                            'done'
                        ).length;
                        const reviseMembersCount = members.filter(
                          (m) =>
                            progress.find((p) => p.topicId === topic.id && p.userId === m.userId)?.status ===
                            'revise'
                        ).length;
                        const helpers = topicHelpers.filter((h) => h.topicId === topic.id);
                        const iAmHelper = helpers.some((h) => h.userId === userId);
                        const topicOpenHelp = openHelpRequests.filter((h) => h.topicId === topic.id);
                        const menuOpen = taskMenuTopicId === topic.id;
                        const askingHelp = stuckTopicId === topic.id;

                        return (
                          <div
                            key={topic.id}
                            className={`p-3 rounded-[16px] border space-y-2.5 ${
                              reviseMembersCount >= 2
                                ? 'bg-[var(--q3-bg)]/35 border-[var(--q3-accent)]'
                                : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)]'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-semibold text-[var(--ink-primary)] break-words">
                                    {topic.title}
                                  </p>
                                  {reviseMembersCount >= 2 && (
                                    <span className="px-2 py-0.5 rounded-full bg-[var(--q3-bg)] border border-[var(--q3-border)] text-[var(--q3-ink)] text-[10px] font-bold">
                                      Needs revise ({reviseMembersCount})
                                    </span>
                                  )}
                                  {topicOpenHelp.length > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-[var(--q1-bg)] border border-[var(--q1-border)] text-[var(--q1-ink)] text-[10px] font-bold">
                                      Help needed ({topicOpenHelp.length})
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                                  {doneMembersCount}/{members.length} done
                                  {helpers.length > 0
                                    ? ` · Can teach: ${helpers.map((h) => h.helperName).join(', ')}`
                                    : ''}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {STATUS_META.map((st) => (
                                  <button
                                    key={st.value}
                                    type="button"
                                    onClick={() =>
                                      progressMut.mutate({
                                        gid: wsGroup.id,
                                        topicId: topic.id,
                                        status: st.value,
                                      })
                                    }
                                    className={`min-h-[44px] px-2.5 py-1 rounded-full border text-[11px] font-semibold ${
                                      myStatus === st.value
                                        ? `${st.pillClass} ring-1 ring-[var(--brand-primary)]`
                                        : 'bg-[var(--bg-surface)] text-[var(--ink-muted)] border-[var(--border-hairline)]'
                                    }`}
                                  >
                                    {st.label}
                                  </button>
                                ))}

                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleHelperMut.mutate({
                                      gid: wsGroup.id,
                                      topicId: topic.id,
                                      canHelp: !iAmHelper,
                                    })
                                  }
                                  aria-pressed={iAmHelper}
                                  className={`min-h-[44px] px-3 py-1.5 rounded-full border text-xs font-semibold ${
                                    iAmHelper
                                      ? 'bg-[var(--mint-bg)] border-[var(--mint-border)] text-[var(--mint-ink)]'
                                      : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-primary)]'
                                  }`}
                                >
                                  I can help
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setStuckTopicId(askingHelp ? null : topic.id);
                                    setStuckNote('');
                                  }}
                                  className="min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--q3-bg)] border border-[var(--q3-border)] text-[var(--q3-ink)] text-xs font-semibold"
                                >
                                  I&apos;m stuck
                                </button>

                                <div className="relative">
                                  <button
                                    type="button"
                                    onClick={() => setTaskMenuTopicId(menuOpen ? null : topic.id)}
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
                                            notes: `${wsGroup.name} · ${activeSubject.title}`,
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
                                            notes: `${wsGroup.name} · ${activeSubject.title}`,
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
                              </div>
                            </div>

                            {askingHelp && (
                              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3 flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  aria-label={`Help question for ${topic.title}`}
                                  value={stuckNote}
                                  onChange={(e) => setStuckNote(e.target.value)}
                                  placeholder="What part is confusing?"
                                  className="flex-1 min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm text-[var(--ink-primary)]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    createHelpMut.mutate({
                                      gid: wsGroup.id,
                                      topicId: topic.id,
                                      note: stuckNote.trim(),
                                    })
                                  }
                                  className="min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold shrink-0"
                                >
                                  Ask
                                </button>
                              </div>
                            )}

                            {topicOpenHelp.length > 0 && (
                              <div className="space-y-2 pt-1">
                                {topicOpenHelp.map((req) => (
                                  <div
                                    key={req.id}
                                    className="rounded-xl bg-[var(--q3-bg)]/60 border border-[var(--q3-border)] p-3 space-y-2 text-xs"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-[var(--q3-ink)]">
                                        {req.requesterName}: {req.note || 'Needs help'}
                                      </span>
                                      {(req.userId === userId || wsGroup.myRole === 'owner') && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            resolveHelpMut.mutate({
                                              gid: wsGroup.id,
                                              helpId: req.id,
                                              resolved: true,
                                            })
                                          }
                                          className="min-h-[36px] px-2.5 rounded-full bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)]"
                                        >
                                          Resolve
                                        </button>
                                      )}
                                    </div>
                                    {(req.replies ?? []).map((rep) => (
                                      <p key={rep.id} className="text-[var(--ink-primary)] pl-2 border-l-2 border-[var(--q3-accent)]">
                                        <span className="font-bold">{rep.authorName}: </span>
                                        {rep.message}
                                      </p>
                                    ))}
                                    <div className="flex gap-1.5">
                                      <input
                                        type="text"
                                        aria-label={`Reply to ${req.requesterName}`}
                                        value={helpReplies[req.id] ?? ''}
                                        onChange={(e) =>
                                          setHelpReplies((prev) => ({
                                            ...prev,
                                            [req.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="Reply with a hint or resource..."
                                        className="flex-1 min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--ink-primary)]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const msg = (helpReplies[req.id] ?? '').trim();
                                          if (msg) {
                                            replyHelpMut.mutate({
                                              gid: wsGroup.id,
                                              helpId: req.id,
                                              message: msg,
                                            });
                                          }
                                        }}
                                        className="min-h-[44px] px-3.5 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] font-semibold"
                                      >
                                        Reply
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : activeTab === 'board' ? (
            /* Shared Tasks & Notes/Links Tab */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Group Tasks */}
              <section className="lg:col-span-6 bento-panel p-5 sm:p-6 space-y-4">
                <h3 className="text-base font-bold text-[var(--ink-primary)]">Group tasks</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const title = newGroupTaskTitle.trim();
                    if (!title) return;
                    addGroupTaskMut.mutate({ gid: wsGroup.id, title });
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    aria-label="New group task"
                    value={newGroupTaskTitle}
                    onChange={(e) => setNewGroupTaskTitle(e.target.value)}
                    placeholder="Solve past paper 2024..."
                    className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)]"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold shrink-0"
                  >
                    Add
                  </button>
                </form>

                {groupTasks.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] py-4 text-center">
                    No shared tasks yet. Personal tasks stay private.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {groupTasks.map((task) => (
                      <div
                        key={task.id}
                        className="p-3 rounded-[14px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            toggleGroupTaskMut.mutate({
                              gid: wsGroup.id,
                              taskId: task.id,
                              done: !task.done,
                            })
                          }
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left min-h-[44px]"
                        >
                          <CheckCircle2
                            size={18}
                            className={
                              task.done
                                ? 'text-[var(--mint-ink)] shrink-0'
                                : 'text-[var(--ink-muted)] shrink-0'
                            }
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-semibold break-words ${
                                task.done ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
                              }`}
                            >
                              {task.title}
                            </p>
                            <p className="text-[11px] text-[var(--ink-muted)]">{task.authorName}</p>
                          </div>
                        </button>
                        {(task.createdBy === userId || wsGroup.myRole === 'owner') && (
                          <button
                            type="button"
                            onClick={() =>
                              deleteGroupTaskMut.mutate({ gid: wsGroup.id, taskId: task.id })
                            }
                            aria-label={`Delete task ${task.title}`}
                            className="min-w-[44px] min-h-[44px] rounded-xl text-[var(--ink-muted)] hover:text-red-600 flex items-center justify-center shrink-0"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Notes & Links */}
              <section className="lg:col-span-6 bento-panel p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <StickyNote size={17} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">Notes &amp; links</h3>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const title = newNoteTitle.trim();
                    if (!title) {
                      setFormError('Enter a note title.');
                      return;
                    }
                    addNoteMut.mutate({
                      gid: wsGroup.id,
                      title,
                      body: newNoteBody.trim(),
                      linkUrl: newNoteUrl.trim() || null,
                    });
                  }}
                  className="rounded-[16px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-3.5 space-y-2.5"
                >
                  <input
                    type="text"
                    aria-label="Note title"
                    value={newNoteTitle}
                    onChange={(e) => setNewNoteTitle(e.target.value)}
                    placeholder="Title (e.g. Lecture 5 Slides)"
                    className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                  />
                  <input
                    type="url"
                    aria-label="Resource link"
                    value={newNoteUrl}
                    onChange={(e) => setNewNoteUrl(e.target.value)}
                    placeholder="https://... (optional link)"
                    className="w-full min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                  />
                  <textarea
                    rows={2}
                    aria-label="Note body"
                    value={newNoteBody}
                    onChange={(e) => setNewNoteBody(e.target.value)}
                    placeholder="Short study note..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base text-[var(--ink-primary)]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="min-h-[44px] px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold"
                    >
                      Share
                    </button>
                  </div>
                </form>

                {groupNotes.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] py-3 text-center">No notes or links yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {groupNotes.map((note) => (
                      <article
                        key={note.id}
                        className="p-3.5 rounded-[14px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-[var(--ink-primary)] break-words">
                              {note.title}
                            </h4>
                            <p className="text-[11px] text-[var(--ink-muted)]">{note.authorName}</p>
                          </div>
                          {(note.createdBy === userId || wsGroup.myRole === 'owner') && (
                            <button
                              type="button"
                              onClick={() =>
                                deleteNoteMut.mutate({ gid: wsGroup.id, noteId: note.id })
                              }
                              aria-label={`Delete note ${note.title}`}
                              className="min-w-[44px] min-h-[44px] rounded-xl text-[var(--ink-muted)] hover:text-red-600 flex items-center justify-center shrink-0"
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        {note.body && (
                          <p className="text-xs text-[var(--ink-secondary)] whitespace-pre-wrap break-words">
                            {note.body}
                          </p>
                        )}
                        {note.linkUrl && (
                          <a
                            href={note.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-accent-ink)] hover:underline break-all"
                          >
                            <ExternalLink size={12} aria-hidden="true" />
                            {note.linkUrl}
                          </a>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            /* Synced Group Focus Timer Tab */
            <section className="bento-panel p-6 sm:p-8 max-w-2xl mx-auto space-y-6 text-center">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <TimerIcon size={18} className="text-[var(--brand-accent-ink)]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">Group timer</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((p) => !p)}
                  aria-pressed={soundEnabled}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-primary)]"
                >
                  {soundEnabled ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
                  {soundEnabled ? 'Sound on' : 'Muted'}
                </button>
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    timerMut.mutate({
                      gid: wsGroup.id,
                      payload: { action: 'setDuration', phase: 'focus', durationSec: 25 * 60 },
                    })
                  }
                  className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold ${
                    timerState?.phase === 'focus' && timerState?.durationSec === 1500
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  Focus 25m
                </button>
                <button
                  type="button"
                  onClick={() =>
                    timerMut.mutate({
                      gid: wsGroup.id,
                      payload: { action: 'setDuration', phase: 'focus', durationSec: 50 * 60 },
                    })
                  }
                  className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold ${
                    timerState?.phase === 'focus' && timerState?.durationSec === 3000
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  Deep 50m
                </button>
                <button
                  type="button"
                  onClick={() =>
                    timerMut.mutate({
                      gid: wsGroup.id,
                      payload: { action: 'setDuration', phase: 'shortBreak', durationSec: 5 * 60 },
                    })
                  }
                  className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold ${
                    timerState?.phase === 'shortBreak'
                      ? 'bg-[var(--mint-bg)] text-[var(--mint-ink)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  Break 5m
                </button>
              </div>

              <div className="py-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                  {timerState?.phase === 'shortBreak' ? 'Group break' : 'Group focus'} ·{' '}
                  {timerState?.status || 'idle'}
                </p>
                <p
                  className="font-mono font-extrabold tabular-nums text-[var(--ink-primary)]"
                  style={{ fontSize: 'clamp(2.5rem, 8vw, 4.25rem)' }}
                >
                  {formatTimerClock(displayTimerSec)}
                </p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Synced for all members · Updated by {timerState?.updatedByName || 'Group'}
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-3">
                {timerState?.status === 'running' ? (
                  <button
                    type="button"
                    onClick={() =>
                      timerMut.mutate({ gid: wsGroup.id, payload: { action: 'pause' } })
                    }
                    className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-sm font-semibold"
                  >
                    <Pause size={16} aria-hidden="true" />
                    Pause
                  </button>
                ) : timerState?.status === 'paused' ? (
                  <button
                    type="button"
                    onClick={() =>
                      timerMut.mutate({ gid: wsGroup.id, payload: { action: 'resume' } })
                    }
                    className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-sm font-semibold"
                  >
                    <Play size={16} aria-hidden="true" />
                    Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      timerMut.mutate({ gid: wsGroup.id, payload: { action: 'start' } })
                    }
                    className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-sm font-semibold"
                  >
                    <Play size={16} aria-hidden="true" />
                    Start
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    timerMut.mutate({ gid: wsGroup.id, payload: { action: 'reset' } })
                  }
                  className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-sm font-semibold text-[var(--ink-primary)]"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
