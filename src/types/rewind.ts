import { z } from 'zod';

export const QuadrantSchema = z.enum(['Q1', 'Q2', 'Q3', 'Q4']);
export type Quadrant = z.infer<typeof QuadrantSchema>;

export const TaskStatusSchema = z.enum(['todo', 'done', 'carried', 'skipped', 'deleted']);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const RepeatFrequencySchema = z.enum(['daily', 'weekdays', 'custom']);
export type RepeatFrequency = z.infer<typeof RepeatFrequencySchema>;

export const TaskScopeSchema = z.enum(['one', 'future', 'all']);
export type TaskScope = z.infer<typeof TaskScopeSchema>;

export const TaskCategorySchema = z.enum([
  'assignment',
  'study',
  'project',
  'health',
  'errand',
  'other',
]);
export type TaskCategory = z.infer<typeof TaskCategorySchema>;

export const GoalCategorySchema = z.enum(['skills', 'projects', 'fitness', 'hobbies']);
export type GoalCategory = z.infer<typeof GoalCategorySchema>;

export const RoutePathSchema = z.enum([
  '/',
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  '/welcome',
  '/today',
  '/matrix',
  '/plan',
  '/focus',
  '/habits',
  '/review',
  '/week',
  '/insights',
  '/goals',
  '/syllabus',
  '/groups',
  '/settings',
  '/privacy',
  '/terms',
  '/help',
  '/changelog',
]);
export type RoutePath = z.infer<typeof RoutePathSchema>;

export const TaskSchema = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string().min(1).max(240),
  notes: z.string().default(''),
  urgent: z.boolean(),
  important: z.boolean(),
  quadrant: QuadrantSchema,
  dueAt: z.string().nullable(),
  estimateMin: z.number().int().min(5).max(480),
  status: TaskStatusSchema,
  carriedCount: z.number().int().min(0),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  autoUrgent: z.boolean().optional(),
  plannedStart: z.string().nullable().optional(), // HH:MM slot on day timeline
  goalId: z.string().nullable().optional(),
  category: TaskCategorySchema.optional(),
  repeatId: z.string().nullable().optional(),
  occurrenceDate: z.string().nullable().optional(), // YYYY-MM-DD in user timezone
  updatedAt: z.string().optional(),
});
export type Task = z.infer<typeof TaskSchema>;

export const TaskRepeatSchema = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string().min(1).max(200),
  notes: z.string().default(''),
  urgent: z.boolean(),
  important: z.boolean(),
  estimateMin: z.number().int().min(5).max(480),
  timeOfDay: z.string().nullable().optional(), // HH:MM or null
  frequency: RepeatFrequencySchema,
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
  startDate: z.string(), // YYYY-MM-DD
  endDate: z.string().nullable().optional(),
  paused: z.boolean().default(false),
  timezone: z.string(),
  goalId: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type TaskRepeat = z.infer<typeof TaskRepeatSchema>;

export const HabitSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string().min(1).max(140),
  targetPerDay: z.number().int().min(1).max(20),
  createdAt: z.string(),
});
export type Habit = z.infer<typeof HabitSchema>;

export const HabitLogSchema = z.object({
  id: z.string(),
  habitId: z.string(),
  userId: z.string(),
  date: z.string(), // YYYY-MM-DD
  value: z.number().int().min(0),
});
export type HabitLog = z.infer<typeof HabitLogSchema>;

export const SleepLogSchema = z.object({
  id: z.string(),
  userId: z.string(),
  date: z.string(), // YYYY-MM-DD
  bedtime: z.string(), // HH:MM
  hours: z.number().min(0).max(24),
});
export type SleepLog = z.infer<typeof SleepLogSchema>;

export const GoalSchema = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string().min(1).max(140),
  category: GoalCategorySchema,
  weeklyTargetHours: z.number().min(0.5).max(40),
  createdAt: z.string(),
});
export type Goal = z.infer<typeof GoalSchema>;

export const TimeLogSchema = z.object({
  id: z.string(),
  taskId: z.string(),
  userId: z.string(),
  startedAt: z.string(),
  endedAt: z.string(),
  distractedCount: z.number().int().min(0).optional(),
});
export type TimeLog = z.infer<typeof TimeLogSchema>;

export const ReviewSchema = z.object({
  id: z.string(),
  userId: z.string(),
  date: z.string(), // YYYY-MM-DD
  mood: z.number().int().min(1).max(5),
  energy: z.number().int().min(1).max(5).default(3),
  wentWell: z.string().max(500),
  didnt: z.string().max(500),
  fix: z.string().max(500),
  q2WatchTaskId: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type Review = z.infer<typeof ReviewSchema>;

export const TimerSessionSnapshotSchema = z.object({
  taskId: z.string().nullable(),
  phase: z.enum(['focus', 'shortBreak', 'longBreak']),
  status: z.enum(['idle', 'running', 'paused']),
  sessionStartedAtIso: z.string().nullable(),
  segmentStartedAtMs: z.number().nullable(),
  accumulatedActiveMs: z.number().min(0),
  endAtMs: z.number().nullable(),
  remainingOnPauseMs: z.number().min(0),
  plannedDurationSec: z.number().min(60),
  completedFocusCount: z.number().int().min(0),
  distractedCount: z.number().int().min(0),
});
export type TimerSessionSnapshot = z.infer<typeof TimerSessionSnapshotSchema>;

export const UserProfileSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100),
  email: z.string().email().optional(),
  timezone: z.string(),
  theme: z.enum(['light', 'dark']),
  createdAt: z.string(),
  pushEnabled: z.boolean().default(false),
  analyticsConsent: z.boolean().default(false),
  onboardingCompleted: z.boolean().default(false),
  primaryGoal: z.enum(['study', 'fitness', 'work', 'mix']).default('study'),
  reviewReminderTime: z.string().default('21:30'),
  dailyAvailableHours: z.number().min(1).max(16).default(6),
  quietHoursStart: z.string().default('22:30'),
  quietHoursEnd: z.string().default('07:00'),
  top3TaskIds: z.array(z.string()).default([]),
  pomodoroFocusMin: z.number().int().min(5).max(120).default(25),
  pomodoroShortBreakMin: z.number().int().min(1).max(30).default(5),
  pomodoroLongBreakMin: z.number().int().min(5).max(60).default(15),
  pomodoroSessionsBeforeLong: z.number().int().min(2).max(8).default(4),
  pomodoroAutoStartBreaks: z.boolean().default(false),
  pomodoroAutoStartNext: z.boolean().default(false),
  pomodoroSoundEnabled: z.boolean().default(true),
  pomodoroSoundVolume: z.number().int().min(0).max(100).default(70),
  activeTimerSession: TimerSessionSnapshotSchema.nullable().optional(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const ParsedTaskCandidateSchema = z.object({
  title: z.string().min(1).max(200),
  urgent: z.boolean(),
  important: z.boolean(),
  dueAt: z.string().nullable(),
  estimateMin: z.number().int().min(5).max(240),
  notes: z.string().default(''),
});
export type ParsedTaskCandidate = z.infer<typeof ParsedTaskCandidateSchema>;

export const SyllabusTopicStatusSchema = z.enum([
  'not_started',
  'learning',
  'done',
  'revise',
]);
export type SyllabusTopicStatus = z.infer<typeof SyllabusTopicStatusSchema>;

export const SyllabusSubjectSchema = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string().min(1).max(140),
  examDate: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type SyllabusSubject = z.infer<typeof SyllabusSubjectSchema>;

export const SyllabusUnitSchema = z.object({
  id: z.string(),
  userId: z.string(),
  subjectId: z.string(),
  title: z.string().min(1).max(140),
  position: z.number().int().min(0),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type SyllabusUnit = z.infer<typeof SyllabusUnitSchema>;

export const SyllabusTopicSchema = z.object({
  id: z.string(),
  userId: z.string(),
  subjectId: z.string(),
  unitId: z.string(),
  title: z.string().min(1).max(200),
  status: SyllabusTopicStatusSchema,
  position: z.number().int().min(0),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type SyllabusTopic = z.infer<typeof SyllabusTopicSchema>;

export const GroupRoleSchema = z.enum(['owner', 'member']);
export type GroupRole = z.infer<typeof GroupRoleSchema>;

export const StudyGroupMemberSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  userId: z.string(),
  role: GroupRoleSchema,
  displayName: z.string(),
  joinedAt: z.string(),
});
export type StudyGroupMember = z.infer<typeof StudyGroupMemberSchema>;

export const StudyGroupSchema = z.object({
  id: z.string(),
  ownerId: z.string(),
  name: z.string().min(1).max(120),
  inviteCode: z.string(),
  nextSessionAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
  members: z.array(StudyGroupMemberSchema).optional(),
  myRole: GroupRoleSchema.optional(),
});
export type StudyGroup = z.infer<typeof StudyGroupSchema>;

export const GroupSyllabusSubjectSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  createdBy: z.string(),
  title: z.string(),
  examDate: z.string().nullable(),
  createdAt: z.string(),
});
export type GroupSyllabusSubject = z.infer<typeof GroupSyllabusSubjectSchema>;

export const GroupSyllabusUnitSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  subjectId: z.string(),
  createdBy: z.string(),
  title: z.string(),
  position: z.number().int().min(0),
  createdAt: z.string(),
});
export type GroupSyllabusUnit = z.infer<typeof GroupSyllabusUnitSchema>;

export const GroupSyllabusTopicSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  subjectId: z.string(),
  unitId: z.string(),
  createdBy: z.string(),
  title: z.string(),
  position: z.number().int().min(0),
  createdAt: z.string(),
});
export type GroupSyllabusTopic = z.infer<typeof GroupSyllabusTopicSchema>;

export const GroupTopicProgressSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  topicId: z.string(),
  userId: z.string(),
  status: SyllabusTopicStatusSchema,
  updatedAt: z.string(),
});
export type GroupTopicProgress = z.infer<typeof GroupTopicProgressSchema>;

export const GroupTaskSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  createdBy: z.string(),
  authorName: z.string(),
  title: z.string(),
  done: z.boolean(),
  createdAt: z.string(),
});
export type GroupTask = z.infer<typeof GroupTaskSchema>;

export const GroupNoteSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  createdBy: z.string(),
  authorName: z.string(),
  title: z.string(),
  body: z.string(),
  linkUrl: z.string().nullable(),
  createdAt: z.string(),
});
export type GroupNote = z.infer<typeof GroupNoteSchema>;

export const GroupTimerStateSchema = z.object({
  groupId: z.string(),
  phase: z.enum(['focus', 'shortBreak']),
  status: z.enum(['idle', 'running', 'paused']),
  durationSec: z.number().int().min(60).max(7200),
  remainingSec: z.number().int().min(0).max(7200),
  endAt: z.string().nullable(),
  updatedByName: z.string(),
  updatedAt: z.string(),
});
export type GroupTimerState = z.infer<typeof GroupTimerStateSchema>;

export const GroupHelpReplySchema = z.object({
  id: z.string(),
  helpId: z.string(),
  userId: z.string(),
  authorName: z.string(),
  message: z.string(),
  createdAt: z.string(),
});
export type GroupHelpReply = z.infer<typeof GroupHelpReplySchema>;

export const GroupTopicHelpSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  topicId: z.string(),
  userId: z.string(),
  requesterName: z.string(),
  note: z.string(),
  resolved: z.boolean(),
  createdAt: z.string(),
  replies: z.array(GroupHelpReplySchema).optional(),
});
export type GroupTopicHelp = z.infer<typeof GroupTopicHelpSchema>;

export const GroupActivitySchema = z.object({
  id: z.string(),
  groupId: z.string(),
  actorId: z.string(),
  actorName: z.string(),
  kind: z.string(),
  summary: z.string(),
  createdAt: z.string(),
});
export type GroupActivity = z.infer<typeof GroupActivitySchema>;

export const GroupTopicHelperSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  topicId: z.string(),
  userId: z.string(),
  helperName: z.string(),
  note: z.string(),
  createdAt: z.string(),
});
export type GroupTopicHelper = z.infer<typeof GroupTopicHelperSchema>;

export interface RewindStoreState {
  profile: UserProfile;
  authenticated: boolean;
  tasks: Task[];
  taskRepeats: TaskRepeat[];
  habits: Habit[];
  habitLogs: HabitLog[];
  sleepLogs: SleepLog[];
  goals: Goal[];
  timeLogs: TimeLog[];
  reviews: Review[];
  lastCarryOverDate: string;
  pendingSyncCount: number;
  cachedWeeklyInsight: {
    weekStart: string;
    insightText: string;
  } | null;
}
