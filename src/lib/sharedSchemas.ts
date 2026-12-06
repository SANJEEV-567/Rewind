import { z } from 'zod';

export const QuadrantSchema = z.enum(['Q1', 'Q2', 'Q3', 'Q4']);
export const TaskStatusSchema = z.enum(['todo', 'done', 'carried', 'deleted']);
export const TaskCategorySchema = z.enum([
  'assignment',
  'study',
  'project',
  'health',
  'errand',
  'other',
]);
export const GoalCategorySchema = z.enum(['skills', 'projects', 'fitness', 'hobbies']);

const IsoTimestampSchema = z
  .string()
  .min(10)
  .max(64)
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO timestamp');

const TimeHhMmSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Expected HH:MM time');
const DateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date');

export const CreateTaskInputSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().trim().min(1, 'Task title is required').max(240),
  notes: z.string().max(1000).default(''),
  urgent: z.boolean(),
  important: z.boolean(),
  dueAt: IsoTimestampSchema.nullable().optional(),
  estimateMin: z.number().int().min(5).max(480).default(25),
  plannedStart: TimeHhMmSchema.nullable().optional(),
  goalId: z.string().max(120).nullable().optional(),
  category: TaskCategorySchema.optional(),
});

export const UpdateTaskInputSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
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
  name: z.string().trim().min(1, 'Habit name is required').max(140),
  targetPerDay: z.number().int().min(1).max(20).default(1),
});

export const LogHabitInputSchema = z.object({
  date: DateKeySchema,
  value: z.number().int().min(0).max(50),
});

export const SleepLogInputSchema = z.object({
  date: DateKeySchema,
  bedtime: TimeHhMmSchema,
  hours: z.number().min(0).max(24),
});

export const CreateGoalInputSchema = z.object({
  title: z.string().trim().min(1, 'Goal title is required').max(140),
  category: GoalCategorySchema,
  weeklyTargetHours: z.number().min(0.5).max(40).default(3),
});

export const TimeLogInputSchema = z
  .object({
    taskId: z.string().min(1).max(120),
    startedAt: IsoTimestampSchema,
    endedAt: IsoTimestampSchema,
    distractedCount: z.number().int().min(0).max(200).optional().default(0),
  })
  .refine((data) => Date.parse(data.endedAt) >= Date.parse(data.startedAt), {
    message: 'endedAt must be greater than or equal to startedAt',
  });

export const UpsertReviewInputSchema = z.object({
  date: DateKeySchema,
  mood: z.number().int().min(1).max(5),
  energy: z.number().int().min(1).max(5).default(3),
  wentWell: z.string().max(500).default(''),
  didnt: z.string().max(500).default(''),
  fix: z.string().max(500).default(''),
  q2WatchTaskId: z.string().max(120).nullable().optional(),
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
  pushSubscription: z
    .object({
      endpoint: z.string().url(),
      keys: z.record(z.string(), z.string()),
    })
    .optional(),
});

export const FeedbackInputSchema = z.object({
  category: z.enum(['bug', 'feedback', 'feature']),
  message: z.string().trim().min(5, 'Describe your feedback in at least 5 characters').max(1500),
  page: z.string().max(120).default('/today'),
  viewport: z.string().max(40).default('unknown'),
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

export const AuthPasswordLoginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const AuthPasswordSignupSchema = AuthPasswordLoginSchema.extend({
  name: z.string().trim().min(1).max(100).optional(),
});
