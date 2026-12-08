import {
  type AiConfigView,
  type AiConversation,
  type AiMessage,
  type AiRole,
  type CalendarEvent,
  DEFAULT_BACKGROUND_CONFIG,
  type FocusMode,
  type FocusSession,
  type NoteItem,
  type PlatformType,
  type ShortcutItem,
  type ShortcutType,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type ThemeMode,
  type UserPreferences,
  type UserProfile,
} from '@bentodesk/shared';
import type {
  aiConfigs,
  aiConversations,
  aiMessages,
  calendarEvents,
  focusSessions,
  notes,
  shortcuts,
  tasks,
  userPreferences,
  users,
} from './schema.js';

export function toUserProfile(row: typeof users.$inferSelect): UserProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toUserPreferences(row: typeof userPreferences.$inferSelect): UserPreferences {
  return {
    theme: row.theme as ThemeMode,
    bentoLayout: row.bentoLayout,
    hiddenWidgets: row.hiddenWidgets,
    background: row.background ?? DEFAULT_BACKGROUND_CONFIG,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toTaskItem(row: typeof tasks.$inferSelect): TaskItem {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status as TaskStatus,
    priority: row.priority as TaskPriority,
    dueDate: row.dueDate ? row.dueDate.toISOString() : null,
    tags: row.tags,
    sortOrder: row.sortOrder,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toNoteItem(row: typeof notes.$inferSelect): NoteItem {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    folder: row.folder,
    tags: row.tags,
    pinned: row.pinned,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toCalendarEvent(row: typeof calendarEvents.$inferSelect): CalendarEvent {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    allDay: row.allDay,
    color: row.color,
    location: row.location,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toFocusSession(row: typeof focusSessions.$inferSelect): FocusSession {
  return {
    id: row.id,
    taskId: row.taskId,
    mode: row.mode as FocusMode,
    durationMinutes: row.durationMinutes,
    completed: row.completed,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt.toISOString(),
  };
}

export function toShortcutItem(row: typeof shortcuts.$inferSelect): ShortcutItem {
  return {
    id: row.id,
    title: row.title,
    type: row.type as ShortcutType,
    target: row.target,
    args: row.args,
    category: row.category,
    icon: row.icon,
    platform: row.platform as PlatformType,
    pinned: row.pinned,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toAiConfigView(row: typeof aiConfigs.$inferSelect): AiConfigView {
  return {
    baseUrl: row.baseUrl,
    model: row.model,
    systemPrompt: row.systemPrompt,
    temperature: row.temperature,
    hasApiKey: row.apiKeyEncrypted.length > 0,
    apiKeyPreview: row.apiKeyPreview,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toAiConversation(row: typeof aiConversations.$inferSelect): AiConversation {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toAiMessage(row: typeof aiMessages.$inferSelect): AiMessage {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role as AiRole,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
  };
}
