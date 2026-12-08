import type {
  AiConfigView,
  AiConversation,
  AiMessage,
  AuthResponse,
  AuthStatusResponse,
  BackgroundConfig,
  BentoLayouts,
  CalendarEvent,
  FocusMode,
  FocusSession,
  FocusStats,
  HealthResponse,
  NoteItem,
  PlatformType,
  ShortcutItem,
  ShortcutType,
  TaskItem,
  TaskPriority,
  TaskStatus,
  ThemeMode,
  UserPreferences,
  UserProfile,
  WidgetId,
} from '@bentodesk/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

import { localStore, streamLocalAiChat } from './localStore';

export type AppMode = 'remote' | 'local';

export interface ApiClientConfig {
  mode: AppMode;
  baseUrl: string;
  token: string | null;
}

let clientConfig: ApiClientConfig = {
  mode: 'remote',
  baseUrl: 'http://localhost:3100',
  token: null,
};

export function configureApiClient(next: Partial<ApiClientConfig>): void {
  clientConfig = {
    ...clientConfig,
    ...next,
    baseUrl: (next.baseUrl ?? clientConfig.baseUrl).replace(/\/+$/, ''),
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (clientConfig.token) {
    headers.set('Authorization', `Bearer ${clientConfig.token}`);
  }

  const res = await fetch(`${clientConfig.baseUrl}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `请求失败 (${res.status})`;
    try {
      const data = (await res.json()) as { message?: string; error?: string };
      if (data.message) message = data.message;
      else if (data.error) message = data.error;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(res.status, message);
  }

  return (await res.json()) as T;
}

const remoteApi = {
  health: (overrideBaseUrl?: string) => {
    const base = (overrideBaseUrl ?? clientConfig.baseUrl).replace(/\/+$/, '');
    return fetch(`${base}/api/health`).then(async (res) => {
      if (!res.ok) throw new ApiError(res.status, '无法连接服务端');
      return (await res.json()) as HealthResponse;
    });
  },

  authStatus: () => request<AuthStatusResponse>('/api/auth/status'),
  setup: (payload: { email: string; name: string; password: string }) =>
    request<AuthResponse>('/api/auth/setup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request<UserProfile>('/api/auth/me'),

  getLayout: () => request<UserPreferences>('/api/layout'),
  updateLayout: (payload: {
    theme?: ThemeMode;
    bentoLayout?: BentoLayouts;
    hiddenWidgets?: WidgetId[];
    background?: BackgroundConfig;
  }) => request<UserPreferences>('/api/layout', { method: 'PUT', body: JSON.stringify(payload) }),

  getTasks: () => request<TaskItem[]>('/api/tasks'),
  createTask: (payload: {
    title: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string | null;
    tags?: string[];
  }) => request<TaskItem>('/api/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      dueDate: string | null;
      tags: string[];
      sortOrder: number;
    }>,
  ) => request<TaskItem>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTask: (id: string) => request<{ ok: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' }),

  getNotes: (params?: { q?: string; folder?: string }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.folder) search.set('folder', params.folder);
    const qs = search.toString();
    return request<NoteItem[]>(`/api/notes${qs ? `?${qs}` : ''}`);
  },
  createNote: (payload: {
    title: string;
    content?: string;
    folder?: string;
    tags?: string[];
    pinned?: boolean;
  }) => request<NoteItem>('/api/notes', { method: 'POST', body: JSON.stringify(payload) }),
  updateNote: (
    id: string,
    payload: Partial<{
      title: string;
      content: string;
      folder: string;
      tags: string[];
      pinned: boolean;
    }>,
  ) => request<NoteItem>(`/api/notes/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteNote: (id: string) => request<{ ok: boolean }>(`/api/notes/${id}`, { method: 'DELETE' }),

  getEvents: () => request<CalendarEvent[]>('/api/events'),
  createEvent: (payload: {
    title: string;
    description?: string;
    startAt: string;
    endAt: string;
    allDay?: boolean;
    color?: string;
    location?: string;
  }) => request<CalendarEvent>('/api/events', { method: 'POST', body: JSON.stringify(payload) }),
  updateEvent: (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      startAt: string;
      endAt: string;
      allDay: boolean;
      color: string;
      location: string;
    }>,
  ) => request<CalendarEvent>(`/api/events/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteEvent: (id: string) => request<{ ok: boolean }>(`/api/events/${id}`, { method: 'DELETE' }),

  getFocusSessions: () => request<{ sessions: FocusSession[]; stats: FocusStats }>('/api/focus-sessions'),
  createFocusSession: (payload: {
    taskId?: string | null;
    mode: FocusMode;
    durationMinutes: number;
    completed?: boolean;
    startedAt: string;
    endedAt: string;
  }) => request<FocusSession>('/api/focus-sessions', { method: 'POST', body: JSON.stringify(payload) }),

  getShortcuts: () => request<ShortcutItem[]>('/api/shortcuts'),
  createShortcut: (payload: {
    title: string;
    type: ShortcutType;
    target: string;
    args?: string[];
    category?: string;
    icon?: string;
    platform?: PlatformType;
    pinned?: boolean;
  }) => request<ShortcutItem>('/api/shortcuts', { method: 'POST', body: JSON.stringify(payload) }),
  updateShortcut: (
    id: string,
    payload: Partial<{
      title: string;
      type: ShortcutType;
      target: string;
      args: string[];
      category: string;
      icon: string;
      platform: PlatformType;
      pinned: boolean;
      sortOrder: number;
    }>,
  ) => request<ShortcutItem>(`/api/shortcuts/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteShortcut: (id: string) =>
    request<{ ok: boolean }>(`/api/shortcuts/${id}`, { method: 'DELETE' }),

  getAiConfig: () => request<AiConfigView>('/api/ai/config'),
  updateAiConfig: (payload: {
    baseUrl: string;
    apiKey?: string;
    model: string;
    systemPrompt?: string;
    temperature?: number;
  }) => request<AiConfigView>('/api/ai/config', { method: 'PUT', body: JSON.stringify(payload) }),

  getConversations: () => request<AiConversation[]>('/api/ai/conversations'),
  createConversation: (title?: string) =>
    request<AiConversation>('/api/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  getMessages: (conversationId: string) =>
    request<AiMessage[]>(`/api/ai/conversations/${conversationId}/messages`),
  deleteConversation: (conversationId: string) =>
    request<{ ok: boolean }>(`/api/ai/conversations/${conversationId}`, { method: 'DELETE' }),
};

function isLocal(): boolean {
  return clientConfig.mode === 'local';
}

export const api: typeof remoteApi = {
  health: remoteApi.health,
  authStatus: remoteApi.authStatus,
  setup: remoteApi.setup,
  login: remoteApi.login,
  me: remoteApi.me,

  getLayout: (...args) => (isLocal() ? localStore.getLayout(...args) : remoteApi.getLayout(...args)),
  updateLayout: (...args) =>
    isLocal() ? localStore.updateLayout(...args) : remoteApi.updateLayout(...args),

  getTasks: (...args) => (isLocal() ? localStore.getTasks(...args) : remoteApi.getTasks(...args)),
  createTask: (...args) =>
    isLocal() ? localStore.createTask(...args) : remoteApi.createTask(...args),
  updateTask: (...args) =>
    isLocal() ? localStore.updateTask(...args) : remoteApi.updateTask(...args),
  deleteTask: (...args) =>
    isLocal() ? localStore.deleteTask(...args) : remoteApi.deleteTask(...args),

  getNotes: (...args) => (isLocal() ? localStore.getNotes(...args) : remoteApi.getNotes(...args)),
  createNote: (...args) =>
    isLocal() ? localStore.createNote(...args) : remoteApi.createNote(...args),
  updateNote: (...args) =>
    isLocal() ? localStore.updateNote(...args) : remoteApi.updateNote(...args),
  deleteNote: (...args) =>
    isLocal() ? localStore.deleteNote(...args) : remoteApi.deleteNote(...args),

  getEvents: (...args) => (isLocal() ? localStore.getEvents(...args) : remoteApi.getEvents(...args)),
  createEvent: (...args) =>
    isLocal() ? localStore.createEvent(...args) : remoteApi.createEvent(...args),
  updateEvent: (...args) =>
    isLocal() ? localStore.updateEvent(...args) : remoteApi.updateEvent(...args),
  deleteEvent: (...args) =>
    isLocal() ? localStore.deleteEvent(...args) : remoteApi.deleteEvent(...args),

  getFocusSessions: (...args) =>
    isLocal() ? localStore.getFocusSessions(...args) : remoteApi.getFocusSessions(...args),
  createFocusSession: (...args) =>
    isLocal() ? localStore.createFocusSession(...args) : remoteApi.createFocusSession(...args),

  getShortcuts: (...args) =>
    isLocal() ? localStore.getShortcuts(...args) : remoteApi.getShortcuts(...args),
  createShortcut: (...args) =>
    isLocal() ? localStore.createShortcut(...args) : remoteApi.createShortcut(...args),
  updateShortcut: (...args) =>
    isLocal() ? localStore.updateShortcut(...args) : remoteApi.updateShortcut(...args),
  deleteShortcut: (...args) =>
    isLocal() ? localStore.deleteShortcut(...args) : remoteApi.deleteShortcut(...args),

  getAiConfig: (...args) =>
    isLocal() ? localStore.getAiConfig(...args) : remoteApi.getAiConfig(...args),
  updateAiConfig: (...args) =>
    isLocal() ? localStore.updateAiConfig(...args) : remoteApi.updateAiConfig(...args),

  getConversations: (...args) =>
    isLocal() ? localStore.getConversations(...args) : remoteApi.getConversations(...args),
  createConversation: (...args) =>
    isLocal() ? localStore.createConversation(...args) : remoteApi.createConversation(...args),
  getMessages: (...args) =>
    isLocal() ? localStore.getMessages(...args) : remoteApi.getMessages(...args),
  deleteConversation: (...args) =>
    isLocal() ? localStore.deleteConversation(...args) : remoteApi.deleteConversation(...args),
};

export async function streamAiChat(
  payload: {
    conversationId?: string;
    message: string;
    includeWorkbenchContext?: boolean;
  },
  handlers: {
    onMeta?: (conversationId: string) => void;
    onDelta?: (chunk: string) => void;
    onDone?: (conversationId: string, messageId: string) => void;
    onError?: (message: string) => void;
  },
  signal?: AbortSignal,
): Promise<void> {
  if (isLocal()) {
    return streamLocalAiChat(payload, handlers, signal);
  }
  const res = await fetch(`${clientConfig.baseUrl}/api/ai/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(clientConfig.token ? { Authorization: `Bearer ${clientConfig.token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let message = `AI 请求失败 (${res.status})`;
    try {
      const err = (await res.json()) as { message?: string };
      if (err.message) message = err.message;
    } catch {
      // ignore
    }
    throw new ApiError(res.status, message);
  }

  if (!res.body) {
    throw new Error('响应流不可用');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;

      try {
        const evt = JSON.parse(jsonStr) as
          | { type: 'meta'; conversationId: string }
          | { type: 'delta'; content: string }
          | { type: 'done'; conversationId: string; messageId: string }
          | { type: 'error'; message: string };

        if (evt.type === 'meta') handlers.onMeta?.(evt.conversationId);
        else if (evt.type === 'delta') handlers.onDelta?.(evt.content);
        else if (evt.type === 'done') handlers.onDone?.(evt.conversationId, evt.messageId);
        else if (evt.type === 'error') handlers.onError?.(evt.message);
      } catch {
        // ignore partial lines
      }
    }
  }
}
