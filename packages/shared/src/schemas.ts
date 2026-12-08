import { z } from 'zod';

export const widgetIdSchema = z.enum(['tasks', 'notes', 'calendar', 'pomodoro', 'launcher', 'ai', 'music']);

export const bentoLayoutItemSchema = z.object({
  i: widgetIdSchema,
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1).max(30),
  minW: z.number().int().min(1).optional(),
  minH: z.number().int().min(1).optional(),
});

export const bentoLayoutsSchema = z.object({
  lg: z.array(bentoLayoutItemSchema),
  md: z.array(bentoLayoutItemSchema),
  sm: z.array(bentoLayoutItemSchema),
});

export const setupAuthSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().min(1).max(64),
  password: z.string().min(6).max(128),
});

export const loginAuthSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

export const backgroundConfigSchema = z.object({
  type: z.enum(['preset', 'transparent', 'solid', 'image']),
  presetId: z.enum(['aurora', 'tahoe', 'sunset', 'emerald', 'nebula', 'silver']),
  solidColor: z.string().trim().min(3).max(32),
  imageUrl: z.string().max(3_000_000),
  blur: z.number().min(0).max(24),
  dim: z.number().min(0).max(75),
});

export const updateLayoutSchema = z.object({
  theme: z.enum(['dark', 'light']).optional(),
  bentoLayout: bentoLayoutsSchema.optional(),
  hiddenWidgets: z.array(widgetIdSchema).optional(),
  background: backgroundConfigSchema.optional(),
});

export const taskStatusSchema = z.enum(['todo', 'in_progress', 'done']);
export const taskPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional().default(''),
  status: taskStatusSchema.optional().default('todo'),
  priority: taskPrioritySchema.optional().default('medium'),
  dueDate: z.string().datetime({ offset: true }).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional().default([]),
  sortOrder: z.number().int().optional().default(0),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  dueDate: z.string().datetime({ offset: true }).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
  sortOrder: z.number().int().optional(),
});

export const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(200000).optional().default(''),
  folder: z.string().trim().min(1).max(64).optional().default('Inbox'),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional().default([]),
  pinned: z.boolean().optional().default(false),
});

export const updateNoteSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(200000).optional(),
  folder: z.string().trim().min(1).max(64).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
  pinned: z.boolean().optional(),
});

export const createEventSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional().default(''),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  allDay: z.boolean().optional().default(false),
  color: z.string().trim().min(3).max(24).optional().default('#6366f1'),
  location: z.string().trim().max(200).optional().default(''),
});

export const updateEventSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  startAt: z.string().datetime({ offset: true }).optional(),
  endAt: z.string().datetime({ offset: true }).optional(),
  allDay: z.boolean().optional(),
  color: z.string().trim().min(3).max(24).optional(),
  location: z.string().trim().max(200).optional(),
});

export const createFocusSessionSchema = z.object({
  taskId: z.string().min(1).nullable().optional().default(null),
  mode: z.enum(['focus', 'short_break', 'long_break']).default('focus'),
  durationMinutes: z.number().int().min(1).max(180),
  completed: z.boolean().optional().default(true),
  startedAt: z.string().datetime({ offset: true }),
  endedAt: z.string().datetime({ offset: true }),
});

export const platformTypeSchema = z.enum(['all', 'darwin', 'win32']);
export const shortcutTypeSchema = z.enum(['url', 'app', 'command']);

export const createShortcutSchema = z.object({
  title: z.string().trim().min(1).max(120),
  type: shortcutTypeSchema,
  target: z.string().trim().min(1).max(1000),
  args: z.array(z.string().max(300)).max(20).optional().default([]),
  category: z.string().trim().min(1).max(64).optional().default('General'),
  icon: z.string().trim().max(32).optional().default('Zap'),
  platform: platformTypeSchema.optional().default('all'),
  pinned: z.boolean().optional().default(true),
  sortOrder: z.number().int().optional().default(0),
});

export const updateShortcutSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  type: shortcutTypeSchema.optional(),
  target: z.string().trim().min(1).max(1000).optional(),
  args: z.array(z.string().max(300)).max(20).optional(),
  category: z.string().trim().min(1).max(64).optional(),
  icon: z.string().trim().max(32).optional(),
  platform: platformTypeSchema.optional(),
  pinned: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export const updateAiConfigSchema = z.object({
  baseUrl: z.string().trim().url().max(500),
  apiKey: z.string().max(500).optional(),
  model: z.string().trim().min(1).max(120),
  systemPrompt: z.string().max(8000).optional().default('You are BentoDesk AI, a concise and helpful personal workbench assistant.'),
  temperature: z.number().min(0).max(2).optional().default(0.7),
});

export const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(120).optional().default('新对话'),
});

export const aiChatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  message: z.string().trim().min(1).max(16000),
  includeWorkbenchContext: z.boolean().optional().default(false),
});
