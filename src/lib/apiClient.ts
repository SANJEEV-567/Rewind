import {
  Goal,
  GoalCategory,
  GroupActivity,
  GroupHelpReply,
  GroupNote,
  GroupSyllabusSubject,
  GroupSyllabusTopic,
  GroupSyllabusUnit,
  GroupTask,
  GroupTimerState,
  GroupTopicHelp,
  GroupTopicHelper,
  GroupTopicProgress,
  Habit,
  HabitLog,
  ParsedTaskCandidate,
  Quadrant,
  RepeatFrequency,
  Review,
  SleepLog,
  StudyGroup,
  SyllabusSubject,
  SyllabusTopic,
  SyllabusTopicStatus,
  SyllabusUnit,
  Task,
  TaskCategory,
  TaskRepeat,
  TaskScope,
  TimeLog,
  UserProfile,
} from '../types/rewind';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
import {
  enqueueOfflineMutation,
  listOfflineMutations,
  removeOfflineMutation,
} from './offlineQueue';

// Auth bearer token & active user id held strictly in JS memory (never localStorage)
let inMemoryToken: string | null = null;
let activeUserId: string | null = null;
let onSessionExpiredHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function setActiveUserId(userId: string | null) {
  activeUserId = userId;
}

export function getActiveUserId(): string | null {
  return activeUserId;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpiredHandler = handler;
}

export interface WorkspacePayload {
  profile: UserProfile;
  tasks: Task[];
  taskRepeats?: TaskRepeat[];
  habits: (Habit & { streak?: number })[];
  habitLogs: HabitLog[];
  sleepLogs: SleepLog[];
  goals: Goal[];
  timeLogs: TimeLog[];
  reviews: Review[];
  dailyScore: {
    score: number;
    q2DoneOrPlanned: number;
    habitsMet: number;
    reviewDone: boolean;
  };
  cachedWeeklyInsight: {
    weekStart: string;
    insightText: string;
  } | null;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  queueIfOffline = false
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine && queueIfOffline && options.method && options.method !== 'GET') {
    await enqueueOfflineMutation(
      {
        method: options.method as 'POST' | 'PATCH' | 'DELETE',
        path,
        body: options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : undefined,
      },
      activeUserId
    );
    throw new Error('OFFLINE_QUEUED');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'rewind-spa',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  let res: Response;
  try {
    res = await fetch(path, { ...options, credentials: 'same-origin', headers });
  } catch (networkErr) {
    if (queueIfOffline && options.method && options.method !== 'GET') {
      await enqueueOfflineMutation(
        {
          method: options.method as 'POST' | 'PATCH' | 'DELETE',
          path,
          body: options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : undefined,
        },
        activeUserId
      );
      throw new Error('OFFLINE_QUEUED');
    }
    throw networkErr;
  }

  if (res.status === 401 && !path.startsWith('/api/auth/')) {
    onSessionExpiredHandler?.();
    throw new Error('Session expired. Please sign in again.');
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errBody = (await res.json()) as { error?: string; code?: string };
      throw new ApiError(errBody.error || `Could not connect (${res.status})`, res.status, errBody.code);
    }
    throw new ApiError(`Could not connect (${res.status})`, res.status);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function loginWithPasswordApi(
  email: string,
  password: string
): Promise<{ token: string; user: { userId: string; email: string; name: string } }> {
  const data = await apiFetch<{ token: string; user: { userId: string; email: string; name: string } }>(
    '/api/auth/login',
    { method: 'POST', body: JSON.stringify({ email, password }) }
  );
  setAuthToken(data.token);
  return data;
}

export async function signupWithPasswordApi(
  email: string,
  password: string,
  name?: string,
  confirmPassword?: string,
  turnstileToken?: string,
  website?: string
): Promise<{ token: string; user: { userId: string; email: string; name: string } }> {
  const data = await apiFetch<{ token: string; user: { userId: string; email: string; name: string } }>(
    '/api/auth/signup',
    {
      method: 'POST',
      body: JSON.stringify({ email, password, name, confirmPassword, turnstileToken, website }),
    }
  );
  setAuthToken(data.token);
  return data;
}

export async function fetchCurrentSessionApi(): Promise<{
  user: { userId: string; email: string; name: string; provider: string };
} | null> {
  try {
    return await apiFetch('/api/auth/me');
  } catch {
    return null;
  }
}

export function forgotPasswordApi(email: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function signupGuardApi(
  email: string,
  turnstileToken?: string,
  website?: string
): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/signup-guard', {
    method: 'POST',
    body: JSON.stringify({ email, turnstileToken, website }),
  });
}

export function loginGuardApi(email: string): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/login-guard', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function reportAuthConfigWarningApi(reason: 'signup_missing_session'): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/config-warning', {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): Promise<{ ok: boolean; token?: string }> {
  const data = await apiFetch<{ ok: boolean; token?: string }>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
  });
  if (data.token) setAuthToken(data.token);
  return data;
}

export function changeEmailApi(
  newEmail: string,
  currentPassword?: string
): Promise<{ ok: boolean; email: string }> {
  return apiFetch('/api/auth/change-email', {
    method: 'POST',
    body: JSON.stringify({ newEmail, currentPassword }),
  });
}

export async function logoutSession(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) }).catch(() => undefined);
  setAuthToken(null);
}

export async function logoutAllSessionsApi(): Promise<void> {
  await apiFetch('/api/auth/logout-all', { method: 'POST', body: JSON.stringify({}) }).catch(
    () => undefined
  );
  setAuthToken(null);
}

export function fetchWorkspace(): Promise<WorkspacePayload> {
  return apiFetch<WorkspacePayload>('/api/workspace');
}

export interface RepeatConfigInput {
  frequency: RepeatFrequency;
  daysOfWeek?: number[];
  startDate?: string;
  endDate?: string | null;
  timeOfDay?: string | null;
}

export function createTaskApi(input: {
  id?: string;
  title: string;
  notes: string;
  urgent: boolean;
  important: boolean;
  dueAt: string | null;
  estimateMin: number;
  plannedStart?: string | null;
  goalId?: string | null;
  category?: TaskCategory;
  repeat?: RepeatConfigInput | null;
}): Promise<{ task: Task | null; taskRepeat?: TaskRepeat | null }> {
  return apiFetch('/api/tasks', { method: 'POST', body: JSON.stringify(input) }, true);
}

export function updateTaskApi(
  taskId: string,
  updates: {
    title?: string;
    notes?: string;
    urgent?: boolean;
    important?: boolean;
    dueAt?: string | null;
    estimateMin?: number;
    status?: 'todo' | 'done' | 'carried' | 'skipped' | 'deleted';
    plannedStart?: string | null;
    goalId?: string | null;
    category?: TaskCategory;
    updatedAt?: string;
    expectedUpdatedAt?: string;
    scope?: TaskScope;
    repeat?: RepeatConfigInput | null;
  }
): Promise<{ task: Task }> {
  return apiFetch(
    `/api/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ ...updates, updatedAt: new Date().toISOString() }),
    },
    true
  );
}

export function moveTaskQuadrantApi(taskId: string, quadrant: Quadrant): Promise<{ task: Task }> {
  return apiFetch(
    `/api/tasks/${encodeURIComponent(taskId)}/move`,
    {
      method: 'POST',
      body: JSON.stringify({ quadrant, updatedAt: new Date().toISOString() }),
    },
    true
  );
}

export function deleteTaskApi(taskId: string, scope: TaskScope = 'one'): Promise<{ ok: boolean }> {
  const qs = scope !== 'one' ? `?scope=${encodeURIComponent(scope)}` : '';
  return apiFetch(`/api/tasks/${encodeURIComponent(taskId)}${qs}`, { method: 'DELETE' }, true);
}

export function updateTaskRepeatApi(
  repeatId: string,
  updates: {
    paused?: boolean;
    endDate?: string | null;
    title?: string;
    notes?: string;
    urgent?: boolean;
    important?: boolean;
    estimateMin?: number;
    frequency?: RepeatFrequency;
    daysOfWeek?: number[];
  }
): Promise<{ taskRepeat: TaskRepeat }> {
  return apiFetch(
    `/api/task-repeats/${encodeURIComponent(repeatId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    },
    true
  );
}

export function deleteTaskRepeatApi(repeatId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/task-repeats/${encodeURIComponent(repeatId)}`, { method: 'DELETE' }, true);
}

export function createHabitApi(
  name: string,
  targetPerDay: number,
  id?: string
): Promise<{ habit: Habit }> {
  return apiFetch('/api/habits', {
    method: 'POST',
    body: JSON.stringify({ id, name, targetPerDay }),
  });
}

export function updateHabitApi(
  habitId: string,
  patch: { name?: string; targetPerDay?: number }
): Promise<{ habit: Habit }> {
  return apiFetch(
    `/api/habits/${encodeURIComponent(habitId)}`,
    { method: 'PATCH', body: JSON.stringify(patch) },
    true
  );
}

export function deleteHabitApi(habitId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/habits/${encodeURIComponent(habitId)}`, { method: 'DELETE' });
}

export function logHabitApi(habitId: string, date: string, value: number): Promise<{ log: HabitLog }> {
  return apiFetch(
    `/api/habits/${encodeURIComponent(habitId)}/log`,
    { method: 'POST', body: JSON.stringify({ date, value }) },
    true
  );
}

export function upsertSleepLogApi(
  date: string,
  bedtime: string,
  hours: number
): Promise<{ sleepLog: SleepLog }> {
  return apiFetch(
    '/api/sleep-logs',
    { method: 'POST', body: JSON.stringify({ date, bedtime, hours }) },
    true
  );
}

export function createGoalApi(
  title: string,
  category: GoalCategory,
  weeklyTargetHours: number,
  id?: string
): Promise<{ goal: Goal }> {
  return apiFetch('/api/goals', {
    method: 'POST',
    body: JSON.stringify({ id, title, category, weeklyTargetHours }),
  });
}

export function deleteGoalApi(goalId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/goals/${encodeURIComponent(goalId)}`, { method: 'DELETE' });
}

export function logTimeSessionApi(
  taskId: string,
  startedAt: string,
  endedAt: string,
  distractedCount = 0,
  id?: string
): Promise<{ timeLog: TimeLog }> {
  return apiFetch(
    '/api/time-logs',
    { method: 'POST', body: JSON.stringify({ id, taskId, startedAt, endedAt, distractedCount }) },
    true
  );
}

export function upsertReviewApi(payload: {
  date: string;
  mood: number;
  energy: number;
  wentWell: string;
  didnt: string;
  fix: string;
  q2WatchTaskId?: string | null;
}): Promise<{ review: Review; tasks: Task[] }> {
  return apiFetch('/api/reviews', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateSettingsApi(updates: Partial<UserProfile>): Promise<{ profile: UserProfile }> {
  return apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify(updates) });
}

export function importLocalWorkspaceApi(payload: {
  tasks?: {
    id?: string;
    title: string;
    notes?: string;
    urgent: boolean;
    important: boolean;
    dueAt?: string | null;
    estimateMin?: number;
  }[];
  habits?: { id?: string; name: string; targetPerDay?: number }[];
  pomodoroSettings?: Record<string, unknown>;
  activeTimerSession?: Record<string, unknown>;
}): Promise<WorkspacePayload> {
  return apiFetch('/api/workspace/import-local', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function submitFeedbackApi(payload: {
  category: 'bug' | 'feedback' | 'feature';
  message: string;
  page: string;
  viewport: string;
  website?: string;
}): Promise<{ ok: boolean; id: string; delivered?: boolean }> {
  return apiFetch('/api/feedback', { method: 'POST', body: JSON.stringify(payload) });
}

export async function exportUserDataApi(format: 'csv' | 'json'): Promise<string> {
  const headers: Record<string, string> = {};
  if (inMemoryToken) headers.Authorization = `Bearer ${inMemoryToken}`;
  const res = await fetch(`/api/export?format=${format}`, {
    credentials: 'same-origin',
    headers,
  });
  if (!res.ok) throw new Error('Could not export.');
  return res.text();
}

export function deleteAccountApi(confirmation?: string): Promise<{ ok: boolean }> {
  return apiFetch('/api/account', {
    method: 'DELETE',
    body: JSON.stringify({ confirmation }),
  });
}

export interface SyllabusPayload {
  subjects: SyllabusSubject[];
  units: SyllabusUnit[];
  topics: SyllabusTopic[];
}

export function fetchSyllabusApi(): Promise<SyllabusPayload> {
  return apiFetch('/api/syllabus');
}

export function createSyllabusSubjectApi(payload: {
  id?: string;
  title: string;
  examDate?: string | null;
}): Promise<{ subject: SyllabusSubject }> {
  return apiFetch('/api/syllabus/subjects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSyllabusSubjectApi(
  subjectId: string,
  updates: { title?: string; examDate?: string | null }
): Promise<{ subject: SyllabusSubject }> {
  return apiFetch(`/api/syllabus/subjects/${subjectId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export function deleteSyllabusSubjectApi(subjectId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/syllabus/subjects/${subjectId}`, { method: 'DELETE' });
}

export function createSyllabusUnitApi(payload: {
  id?: string;
  subjectId: string;
  title: string;
  topics?: string[];
}): Promise<{ unit: SyllabusUnit; topics: SyllabusTopic[] }> {
  return apiFetch('/api/syllabus/units', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteSyllabusUnitApi(unitId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/syllabus/units/${unitId}`, { method: 'DELETE' });
}

export function createSyllabusTopicsApi(payload: {
  unitId: string;
  titles: string[];
}): Promise<{ topics: SyllabusTopic[] }> {
  return apiFetch('/api/syllabus/topics', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSyllabusTopicApi(
  topicId: string,
  updates: { title?: string; status?: SyllabusTopicStatus }
): Promise<{ topic: SyllabusTopic }> {
  return apiFetch(`/api/syllabus/topics/${topicId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export function deleteSyllabusTopicApi(topicId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/syllabus/topics/${topicId}`, { method: 'DELETE' });
}

export function fetchStudyGroupsApi(): Promise<{ groups: StudyGroup[] }> {
  return apiFetch('/api/groups');
}

export function createStudyGroupApi(payload: {
  name: string;
  nextSessionAt?: string | null;
}): Promise<{ group: StudyGroup }> {
  return apiFetch('/api/groups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function joinStudyGroupApi(inviteCode: string): Promise<{ group: StudyGroup }> {
  return apiFetch('/api/groups/join', {
    method: 'POST',
    body: JSON.stringify({ inviteCode }),
  });
}

export function updateStudyGroupApi(
  groupId: string,
  updates: { name?: string; nextSessionAt?: string | null }
): Promise<{ group: StudyGroup }> {
  return apiFetch(`/api/groups/${groupId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export function leaveStudyGroupApi(groupId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/groups/${groupId}/leave`, { method: 'DELETE' });
}

export function deleteStudyGroupApi(groupId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/groups/${groupId}`, { method: 'DELETE' });
}

export function removeGroupMemberApi(groupId: string, memberUserId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/groups/${groupId}/members/${memberUserId}`, { method: 'DELETE' });
}

export function toggleGroupTopicHelperApi(
  groupId: string,
  topicId: string,
  canHelp: boolean,
  note = ''
): Promise<{ active: boolean; helper?: GroupTopicHelper }> {
  return apiFetch(`/api/groups/${groupId}/syllabus/topics/${topicId}/helper`, {
    method: 'POST',
    body: JSON.stringify({ canHelp, note }),
  });
}

export interface GroupWorkspacePayload {
  group: StudyGroup;
  subjects: GroupSyllabusSubject[];
  units: GroupSyllabusUnit[];
  topics: GroupSyllabusTopic[];
  progress: GroupTopicProgress[];
  tasks: GroupTask[];
  notes: GroupNote[];
  timer: GroupTimerState;
  helpRequests: GroupTopicHelp[];
  topicHelpers: GroupTopicHelper[];
  activity: GroupActivity[];
}

export function fetchGroupWorkspaceApi(groupId: string): Promise<GroupWorkspacePayload> {
  return apiFetch(`/api/groups/${groupId}/workspace`);
}

export function createGroupSubjectApi(
  groupId: string,
  payload: { title: string; examDate?: string | null }
): Promise<{ subject: GroupSyllabusSubject }> {
  return apiFetch(`/api/groups/${groupId}/syllabus/subjects`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteGroupSubjectApi(groupId: string, subjectId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/groups/${groupId}/syllabus/subjects/${subjectId}`, { method: 'DELETE' });
}

export function createGroupUnitApi(
  groupId: string,
  payload: { subjectId: string; title: string; topics?: string[] }
): Promise<{ unit: GroupSyllabusUnit; topics: GroupSyllabusTopic[] }> {
  return apiFetch(`/api/groups/${groupId}/syllabus/units`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createGroupTopicsApi(
  groupId: string,
  payload: { unitId: string; titles: string[] }
): Promise<{ topics: GroupSyllabusTopic[] }> {
  return apiFetch(`/api/groups/${groupId}/syllabus/topics`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateGroupTopicProgressApi(
  groupId: string,
  topicId: string,
  status: SyllabusTopicStatus
): Promise<{ progress: GroupTopicProgress }> {
  return apiFetch(`/api/groups/${groupId}/syllabus/topics/${topicId}/progress`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function createGroupTaskApi(groupId: string, title: string): Promise<{ task: GroupTask }> {
  return apiFetch(`/api/groups/${groupId}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function toggleGroupTaskApi(
  groupId: string,
  taskId: string,
  done: boolean
): Promise<{ task: GroupTask }> {
  return apiFetch(`/api/groups/${groupId}/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify({ done }),
  });
}

export function deleteGroupTaskApi(groupId: string, taskId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/groups/${groupId}/tasks/${taskId}`, { method: 'DELETE' });
}

export function createGroupNoteApi(
  groupId: string,
  payload: { title: string; body: string; linkUrl?: string | null }
): Promise<{ note: GroupNote }> {
  return apiFetch(`/api/groups/${groupId}/notes`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteGroupNoteApi(groupId: string, noteId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/groups/${groupId}/notes/${noteId}`, { method: 'DELETE' });
}

export function updateGroupTimerApi(
  groupId: string,
  payload: {
    action: 'start' | 'pause' | 'resume' | 'reset' | 'setDuration';
    phase?: 'focus' | 'shortBreak';
    durationSec?: number;
  }
): Promise<{ timer: GroupTimerState }> {
  return apiFetch(`/api/groups/${groupId}/timer`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createGroupHelpApi(
  groupId: string,
  payload: { topicId: string; note: string }
): Promise<{ help: GroupTopicHelp }> {
  return apiFetch(`/api/groups/${groupId}/help`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createGroupHelpReplyApi(
  groupId: string,
  helpId: string,
  message: string
): Promise<{ reply: GroupHelpReply }> {
  return apiFetch(`/api/groups/${groupId}/help/${helpId}/replies`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export function resolveGroupHelpApi(
  groupId: string,
  helpId: string,
  resolved: boolean
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/groups/${groupId}/help/${helpId}`, {
    method: 'PATCH',
    body: JSON.stringify({ resolved }),
  });
}

export function parseTasksAiApi(
  input: string,
  nowIso: string
): Promise<{ tasks: ParsedTaskCandidate[]; cached?: boolean; remainingQuota?: number }> {
  return apiFetch('/api/ai/parse-tasks', {
    method: 'POST',
    body: JSON.stringify({ input, nowIso }),
  });
}

export function weeklyInsightAiApi(payload: {
  weekStart: string;
  quadrantPct: Record<Quadrant, number>;
  completionRate: number;
  bestDay: string;
  worstDay: string;
  totalMinutesLogged: number;
}): Promise<{ insightText: string; cached?: boolean; remainingQuota?: number }> {
  return apiFetch('/api/ai/weekly-insight', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function flushOfflineMutations(userId?: string | null): Promise<number> {
  const queue = await listOfflineMutations(userId ?? activeUserId);
  let synced = 0;
  for (const item of queue) {
    try {
      await apiFetch(item.path, {
        method: item.method,
        body: item.body ? JSON.stringify(item.body) : undefined,
      });
      await removeOfflineMutation(item.id);
      synced += 1;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 409)) {
        // Discard resolved/stale queued operation so subsequent offline writes can still flush
        await removeOfflineMutation(item.id);
        continue;
      }
      break;
    }
  }
  return synced;
}
