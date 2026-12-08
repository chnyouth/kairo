export type PlatformType = 'all' | 'darwin' | 'win32';

export type WidgetId = 'tasks' | 'notes' | 'calendar' | 'pomodoro' | 'launcher' | 'ai' | 'music';

export type WidgetCategory = 'productivity' | 'media' | 'tools' | 'ai';

export type WidgetPlacement = 'overview' | 'shelf' | 'floating';

export type WidgetSizeKey = 'S' | 'M' | 'L';

export type ThemeMode = 'dark' | 'light';

export type BackgroundType = 'preset' | 'transparent' | 'solid' | 'image';
export type BackgroundPresetId = 'aurora' | 'tahoe' | 'sunset' | 'emerald' | 'nebula' | 'silver';

export interface BackgroundConfig {
  type: BackgroundType;
  presetId: BackgroundPresetId;
  solidColor: string;
  imageUrl: string;
  blur: number;
  dim: number;
}

export interface BentoLayoutItem {
  i: WidgetId;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
}

export interface BentoLayouts {
  lg: BentoLayoutItem[];
  md: BentoLayoutItem[];
  sm: BentoLayoutItem[];
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthStatusResponse {
  initialized: boolean;
  allowRegistration: boolean;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface UserPreferences {
  theme: ThemeMode;
  bentoLayout: BentoLayouts;
  hiddenWidgets: WidgetId[];
  background: BackgroundConfig;
  updatedAt: string;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  tags: string[];
  sortOrder: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  color: string;
  location: string;
  createdAt: string;
  updatedAt: string;
}

export type FocusMode = 'focus' | 'short_break' | 'long_break';

export interface FocusSession {
  id: string;
  taskId: string | null;
  mode: FocusMode;
  durationMinutes: number;
  completed: boolean;
  startedAt: string;
  endedAt: string;
}

export interface FocusStats {
  todayMinutes: number;
  todayCount: number;
  weekMinutes: number;
  weekCount: number;
}

export type ShortcutType = 'url' | 'app' | 'command';

export interface ShortcutItem {
  id: string;
  title: string;
  type: ShortcutType;
  target: string;
  args: string[];
  category: string;
  icon: string;
  platform: PlatformType;
  pinned: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AiConfigView {
  baseUrl: string;
  model: string;
  systemPrompt: string;
  temperature: number;
  hasApiKey: boolean;
  apiKeyPreview: string | null;
  updatedAt: string;
}

export interface AiConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export type AiRole = 'system' | 'user' | 'assistant';

export interface AiMessage {
  id: string;
  conversationId: string;
  role: AiRole;
  content: string;
  createdAt: string;
}

export interface HealthResponse {
  ok: boolean;
  db: 'postgres' | 'pglite';
  timestamp: string;
}
