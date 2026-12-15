import { z } from 'zod';
import {
  GoalCategorySchema,
  QuadrantSchema,
  RepeatFrequencySchema,
  SyllabusTopicStatusSchema,
  TaskCategorySchema,
  TaskScopeSchema,
  TaskStatusSchema,
  TimerSessionSnapshotSchema,
} from '../types/rewind.js';

const IsoTimestampSchema = z
  .string()
  .min(10)
  .max(64)
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO timestamp');

const TimeHhMmSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Expected HH:MM time');
const DateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date');

export const RepeatConfigInputSchema = z
  .object({
    frequency: RepeatFrequencySchema,
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    startDate: DateKeySchema.optional(),
    endDate: DateKeySchema.nullable().optional(),
    timeOfDay: TimeHhMmSchema.nullable().optional(),
  })
  .refine(
    (data) => data.frequency !== 'custom' || data.daysOfWeek.length > 0,
    { message: 'Pick at least one day', path: ['daysOfWeek'] }
  );
export type RepeatConfigInput = z.infer<typeof RepeatConfigInputSchema>;

export const CreateTaskInputSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().trim().min(1, 'Task title is required').max(200),
  notes: z.string().max(1000).default(''),
  urgent: z.boolean(),
  important: z.boolean(),
  dueAt: IsoTimestampSchema.nullable().optional(),
  estimateMin: z.number().int().min(5).max(480).default(25),
  plannedStart: TimeHhMmSchema.nullable().optional(),
  goalId: z.string().max(120).nullable().optional(),
  category: TaskCategorySchema.optional(),
  repeat: RepeatConfigInputSchema.nullable().optional(),
});

export const UpdateTaskInputSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(200).optional(),
  notes: z.string().max(1000).optional(),
  urgent: z.boolean().optional(),
  important: z.boolean().optional(),
  dueAt: IsoTimestampSchema.nullable().optional(),
  estimateMin: z.number().int().min(5).max(480).optional(),
  status: TaskStatusSchema.optional(),
  plannedStart: TimeHhMmSchema.nullable().optional(),
  goalId: z.string().max(120).nullable().optional(),
  category: TaskCategorySchema.optional(),
  updatedAt: IsoTimestampSchema.optional(),
  expectedUpdatedAt: IsoTimestampSchema.optional(),
  scope: TaskScopeSchema.optional(),
  repeat: RepeatConfigInputSchema.nullable().optional(),
});

export const UpdateRepeatRuleInputSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  notes: z.string().max(1000).optional(),
  urgent: z.boolean().optional(),
  important: z.boolean().optional(),
  estimateMin: z.number().int().min(5).max(480).optional(),
  timeOfDay: TimeHhMmSchema.nullable().optional(),
  frequency: RepeatFrequencySchema.optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  endDate: DateKeySchema.nullable().optional(),
  paused: z.boolean().optional(),
});

export const MoveQuadrantInputSchema = z.object({
  quadrant: QuadrantSchema,
  updatedAt: IsoTimestampSchema.optional(),
});

export const TaskQuerySchema = z.object({
  quadrant: QuadrantSchema.optional(),
  date: DateKeySchema.optional(),
});

export const ExportQuerySchema = z.object({
  format: z.enum(['json', 'csv']).default('json'),
});

export const CreateHabitInputSchema = z.object({
  id: z.string().max(120).optional(),
  name: z.string().trim().min(1, 'Habit name is required').max(140),
  targetPerDay: z.number().int().min(1).max(20).default(1),
});

export const UpdateHabitInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Habit name is required').max(140).optional(),
    targetPerDay: z.number().int().min(1).max(20).optional(),
  })
  .refine((v) => v.name !== undefined || v.targetPerDay !== undefined, {
    message: 'Nothing to update',
  });

export const LogHabitInputSchema = z.object({
  id: z.string().max(120).optional(),
  date: DateKeySchema,
  value: z.number().int().min(0).max(50),
});

export const SleepLogInputSchema = z.object({
  id: z.string().max(120).optional(),
  date: DateKeySchema,
  bedtime: TimeHhMmSchema,
  hours: z.number().min(0).max(24),
});

export const CreateGoalInputSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().trim().min(1, 'Goal title is required').max(140),
  category: GoalCategorySchema,
  weeklyTargetHours: z.number().min(0.5).max(40).default(3),
});

export const TimeLogInputSchema = z
  .object({
    id: z.string().max(120).optional(),
    taskId: z.string().min(1).max(120),
    startedAt: IsoTimestampSchema,
    endedAt: IsoTimestampSchema,
    distractedCount: z.number().int().min(0).max(200).optional().default(0),
  })
  .refine((data) => Date.parse(data.endedAt) >= Date.parse(data.startedAt), {
    message: 'endedAt must be greater than or equal to startedAt',
  });

export const UpsertReviewInputSchema = z.object({
  id: z.string().max(120).optional(),
  date: DateKeySchema,
  mood: z.number().int().min(1).max(5),
  energy: z.number().int().min(1).max(5).default(3),
  wentWell: z.string().max(500).default(''),
  didnt: z.string().max(500).default(''),
  fix: z.string().max(500).default(''),
  q2WatchTaskId: z.string().max(120).nullable().optional(),
});

export const PomodoroSettingsSchema = z.object({
  pomodoroFocusMin: z.number().int().min(5, 'Focus must be 5–120 minutes.').max(120, 'Focus must be 5–120 minutes.'),
  pomodoroShortBreakMin: z.number().int().min(1, 'Short break must be 1–30 minutes.').max(30, 'Short break must be 1–30 minutes.'),
  pomodoroLongBreakMin: z.number().int().min(5, 'Long break must be 5–60 minutes.').max(60, 'Long break must be 5–60 minutes.'),
  pomodoroSessionsBeforeLong: z.number().int().min(2, 'Sessions before long break must be 2–8.').max(8, 'Sessions before long break must be 2–8.'),
  pomodoroAutoStartBreaks: z.boolean(),
  pomodoroAutoStartNext: z.boolean(),
  pomodoroSoundEnabled: z.boolean(),
  pomodoroSoundVolume: z.number().int().min(0).max(100),
});

export const UpdateSettingsInputSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  timezone: z.string().min(1).max(80).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  pushEnabled: z.boolean().optional(),
  analyticsConsent: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
  primaryGoal: z.enum(['study', 'fitness', 'work', 'mix']).optional(),
  reviewReminderTime: TimeHhMmSchema.optional(),
  dailyAvailableHours: z.number().min(1).max(16).optional(),
  quietHoursStart: TimeHhMmSchema.optional(),
  quietHoursEnd: TimeHhMmSchema.optional(),
  top3TaskIds: z.array(z.string().max(120)).max(3).optional(),
  pomodoroFocusMin: PomodoroSettingsSchema.shape.pomodoroFocusMin.optional(),
  pomodoroShortBreakMin: PomodoroSettingsSchema.shape.pomodoroShortBreakMin.optional(),
  pomodoroLongBreakMin: PomodoroSettingsSchema.shape.pomodoroLongBreakMin.optional(),
  pomodoroSessionsBeforeLong: PomodoroSettingsSchema.shape.pomodoroSessionsBeforeLong.optional(),
  pomodoroAutoStartBreaks: PomodoroSettingsSchema.shape.pomodoroAutoStartBreaks.optional(),
  pomodoroAutoStartNext: PomodoroSettingsSchema.shape.pomodoroAutoStartNext.optional(),
  pomodoroSoundEnabled: PomodoroSettingsSchema.shape.pomodoroSoundEnabled.optional(),
  pomodoroSoundVolume: PomodoroSettingsSchema.shape.pomodoroSoundVolume.optional(),
  activeTimerSession: TimerSessionSnapshotSchema.nullable().optional(),
  pushSubscription: z
    .object({
      endpoint: z.string().url(),
      keys: z.record(z.string(), z.string()),
    })
    .optional(),
});

export const ImportLocalWorkspaceSchema = z.object({
  tasks: z.array(CreateTaskInputSchema).max(100).optional().default([]),
  habits: z.array(CreateHabitInputSchema).max(50).optional().default([]),
  pomodoroSettings: PomodoroSettingsSchema.partial().optional(),
  activeTimerSession: TimerSessionSnapshotSchema.nullable().optional(),
});

function stripControlChars(value: string): string {
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

export const FeedbackInputSchema = z.object({
  category: z.enum(['bug', 'feedback', 'feature']).default('feedback'),
  message: z.preprocess(
    (v) => (typeof v === 'string' ? stripControlChars(v).trim() : v),
    z
      .string()
      .min(5, 'Write 5 to 2000 characters.')
      .max(2000, 'Write 5 to 2000 characters.')
  ),
  page: z.preprocess(
    (v) => (typeof v === 'string' ? stripControlChars(v).trim() : v),
    z.string().max(120).default('/today')
  ),
  viewport: z.preprocess(
    (v) => (typeof v === 'string' ? stripControlChars(v).trim() : v),
    z.string().max(40).default('unknown')
  ),
  website: z.string().max(200).optional(),
});

export const ParseTasksBodySchema = z.object({
  input: z.string().trim().min(2).max(500),
  nowIso: IsoTimestampSchema.optional(),
});

export const ParsedAiTaskSchema = z.object({
  title: z.string().trim().min(1).max(240),
  urgent: z.boolean(),
  important: z.boolean(),
  dueAt: z.string().nullable().optional().default(null),
  estimateMin: z.number().int().min(5).max(480).default(25),
  notes: z.string().max(1000).default(''),
});

export const ParsedAiTasksResponseSchema = z.array(ParsedAiTaskSchema).min(1).max(10);

export const WeeklyInsightBodySchema = z.object({
  weekStart: z.string().min(4).max(32),
  quadrantPct: z.object({
    Q1: z.number().min(0).max(100),
    Q2: z.number().min(0).max(100),
    Q3: z.number().min(0).max(100),
    Q4: z.number().min(0).max(100),
  }),
  completionRate: z.number().min(0).max(100),
  bestDay: z.string().max(40),
  worstDay: z.string().max(40),
  totalMinutesLogged: z.number().min(0).max(10080),
});

export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(254, 'Email address is too long.');

export const PasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be 128 characters or fewer.');

export const AuthPasswordLoginSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});

export const AuthPasswordSignupSchema = AuthPasswordLoginSchema.extend({
  name: z.string().trim().min(1, 'Name is required.').max(100).optional(),
  confirmPassword: z.string().optional(),
  turnstileToken: z.string().max(4096).optional(),
  website: z.string().max(200).optional(),
}).refine(
  (data) => data.confirmPassword === undefined || data.password === data.confirmPassword,
  {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  }
);

export const AuthSignupFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name.').max(100),
    email: EmailSchema,
    password: PasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
    turnstileToken: z.string().max(4096).optional(),
    website: z.string().max(200).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const AuthForgotPasswordSchema = z.object({
  email: EmailSchema,
});

export const AuthSignupGuardSchema = z.object({
  email: EmailSchema,
  turnstileToken: z.string().max(4096).optional(),
  website: z.string().max(200).optional(),
});

export const AuthResetPasswordSchema = z
  .object({
    password: PasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const ChangePasswordSchema = z
  .object({
    currentPassword: PasswordSchema,
    newPassword: PasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Choose a new password that differs from your current one.',
    path: ['newPassword'],
  });

export const ChangeEmailSchema = z.object({
  newEmail: EmailSchema,
  currentPassword: PasswordSchema.optional(),
});

export const DeleteAccountConfirmSchema = z.object({
  confirmation: z.string().trim().min(1, 'Type your email or current password to confirm.'),
});

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3;
  label: 'Too short' | 'Fair' | 'Good' | 'Strong';
  hint: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (password.length < 8) {
    return {
      score: 0,
      label: 'Too short',
      hint: `Add ${8 - password.length} more chars.`,
    };
  }
  const hasSpacesOrLength16 = password.length >= 16 || (password.length >= 12 && /\s/.test(password));
  const variedChars =
    (/[a-z]/.test(password) ? 1 : 0) +
    (/[A-Z]/.test(password) ? 1 : 0) +
    (/[0-9]/.test(password) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(password) ? 1 : 0);

  if (hasSpacesOrLength16 || (password.length >= 12 && variedChars >= 3)) {
    return {
      score: 3,
      label: 'Strong',
      hint: 'Great length.',
    };
  }
  if (password.length >= 12 || variedChars >= 2) {
    return {
      score: 2,
      label: 'Good',
      hint: 'Good. 12+ is stronger.',
    };
  }
  return {
    score: 1,
    label: 'Fair',
    hint: '8+ ok. Try 12+.',
  };
}

export const CreateSyllabusSubjectInputSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().trim().min(1, 'Subject name is required').max(140),
  examDate: DateKeySchema.nullable().optional(),
});

export const UpdateSyllabusSubjectInputSchema = z.object({
  title: z.string().trim().min(1, 'Subject name is required').max(140).optional(),
  examDate: DateKeySchema.nullable().optional(),
});

export const CreateSyllabusUnitInputSchema = z.object({
  id: z.string().max(120).optional(),
  subjectId: z.string().min(1).max(120),
  title: z.string().trim().min(1, 'Unit name is required').max(140),
  topics: z.array(z.string().trim().min(1).max(200)).max(200).optional(),
});

export const CreateSyllabusTopicsBatchInputSchema = z.object({
  unitId: z.string().min(1).max(120),
  titles: z.array(z.string().trim().min(1, 'Topic is required').max(200)).min(1).max(200),
});

export const UpdateSyllabusTopicInputSchema = z.object({
  title: z.string().trim().min(1, 'Topic is required').max(200).optional(),
  status: SyllabusTopicStatusSchema.optional(),
});

export const CreateStudyGroupInputSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(120),
  nextSessionAt: IsoTimestampSchema.nullable().optional(),
});

export const UpdateStudyGroupInputSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(120).optional(),
  nextSessionAt: IsoTimestampSchema.nullable().optional(),
});

export const JoinStudyGroupInputSchema = z.object({
  inviteCode: z.string().trim().min(4, 'Invite code is required').max(32),
});

export const GroupTopicProgressInputSchema = z.object({
  status: SyllabusTopicStatusSchema,
});

export const CreateGroupTaskInputSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(200),
});

export const UpdateGroupTaskInputSchema = z.object({
  done: z.boolean(),
});

export const CreateGroupNoteInputSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160),
  body: z.string().max(2000).default(''),
  linkUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const u = new URL(val);
          return u.protocol === 'http:' || u.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Link must start with http:// or https://' }
    ),
});

export const GroupTimerActionInputSchema = z.object({
  action: z.enum(['start', 'pause', 'resume', 'reset', 'setDuration']),
  phase: z.enum(['focus', 'shortBreak']).optional(),
  durationSec: z.number().int().min(60).max(7200).optional(),
});

export const CreateGroupHelpInputSchema = z.object({
  topicId: z.string().min(1).max(120),
  note: z.string().max(500).default(''),
});

export const CreateGroupHelpReplyInputSchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(800),
});

export const ResolveGroupHelpInputSchema = z.object({
  resolved: z.boolean(),
});

export const ToggleGroupTopicHelperInputSchema = z.object({
  canHelp: z.boolean(),
  note: z.string().max(300).default(''),
});

export function normalizeAuthError(err: unknown): {
  message: string;
  alreadyRegistered?: boolean;
  rateLimited?: boolean;
  expiredSession?: boolean;
} {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const lower = raw.toLowerCase();

  if (lower.includes('email not confirmed') || lower.includes('confirm your email')) {
    return {
      message: 'Account waiting confirmation. Ask support.',
    };
  }
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid email or password') ||
    lower.includes('email or password is incorrect') ||
    lower.includes('invalid_credentials')
  ) {
    return { message: 'Email or password is incorrect.' };
  }
  if (
    lower.includes('too many') ||
    lower.includes('rate limit') ||
    lower.includes('429') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('over_request_rate_limit')
  ) {
    return {
      message: 'Too many tries. Wait and retry.',
      rateLimited: true,
    };
  }
  if (lower.includes('weak') || lower.includes('password should be at least')) {
    return { message: 'Use 8+ chars (12+ recommended).' };
  }
  if (
    lower.includes('expired') ||
    lower.includes('session missing') ||
    lower.includes('auth session missing') ||
    lower.includes('otp_expired')
  ) {
    return {
      message: 'Link expired. Request a new one.',
      expiredSession: true,
    };
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  ) {
    return { message: 'Check internet and try again.' };
  }
  if (lower.includes('same password')) {
    return { message: 'Pick a new password.' };
  }
  if (
    lower.includes('user already registered') ||
    lower.includes('already exists') ||
    lower.includes('already registered') ||
    lower.includes('email_exists') ||
    lower.includes('try logging in instead')
  ) {
    return {
      message: 'Try logging in instead.',
      alreadyRegistered: true,
    };
  }
  return { message: raw || 'Could not sign in. Try again.' };
}
