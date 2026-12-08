import {
  type AiConfigView,
  type AiConversation,
  type AiMessage,
  type BackgroundConfig,
  type BentoLayouts,
  type CalendarEvent,
  DEFAULT_BACKGROUND_CONFIG,
  DEFAULT_BENTO_LAYOUTS,
  DEFAULT_HIDDEN_WIDGETS,
  type FocusMode,
  type FocusSession,
  type FocusStats,
  type NoteItem,
  type PlatformType,
  type ShortcutItem,
  type ShortcutType,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type ThemeMode,
  type UserPreferences,
  type WidgetId,
} from '@bentodesk/shared';

export const STORAGE_LOCAL_DATA = 'bentodesk.localData.v1';

interface LocalAiConfig extends AiConfigView {
  apiKey: string | null;
}

interface LocalStoreData {
  version: 1;
  preferences: UserPreferences;
  tasks: TaskItem[];
  notes: NoteItem[];
  events: CalendarEvent[];
  focusSessions: FocusSession[];
  shortcuts: ShortcutItem[];
  aiConfig: LocalAiConfig;
  conversations: AiConversation[];
  messages: Record<string, AiMessage[]>;
}

function nowIso(): string {
  return new Date().toISOString();
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function maskApiKey(apiKey: string | null): string | null {
  if (!apiKey) return null;
  if (apiKey.length <= 8) return '••••••••';
  return `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}`;
}

function createStarterData(): LocalStoreData {
  const created = nowIso();
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 10, 0, 0);
  const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 11, 0, 0);
  const tomorrowStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 15, 0, 0);
  const tomorrowEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 16, 0, 0);
  const focusStart = new Date(today.getTime() - 25 * 60_000).toISOString();

  return {
    version: 1,
    preferences: {
      theme: 'light',
      bentoLayout: structuredClone(DEFAULT_BENTO_LAYOUTS),
      hiddenWidgets: [...DEFAULT_HIDDEN_WIDGETS],
      background: structuredClone(DEFAULT_BACKGROUND_CONFIG),
      updatedAt: created,
    },
    tasks: [
      {
        id: createId('task'),
        title: '熟悉 Kairo 本地工作台布局与卡片拖拽',
        description: '可以在左下角解锁布局，自由拖拽或缩放任意 Bento 模块。',
        status: 'todo',
        priority: 'medium',
        dueDate: todayEnd.toISOString(),
        tags: ['工作台'],
        sortOrder: 0,
        completedAt: null,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: createId('task'),
        title: '配置本地 AI 模型接口（可选）',
        description: '前往「设置 -> AI 配置」填写 OpenAI 兼容 Base URL 与 API Key。',
        status: 'in_progress',
        priority: 'high',
        dueDate: null,
        tags: ['AI'],
        sortOrder: 1,
        completedAt: null,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: createId('task'),
        title: '体验番茄钟专注计时',
        description: '尝试完成一次 25 分钟深度工作周期。',
        status: 'done',
        priority: 'low',
        dueDate: null,
        tags: ['专注'],
        sortOrder: 2,
        completedAt: created,
        createdAt: created,
        updatedAt: created,
      },
    ],
    notes: [
      {
        id: createId('note'),
        title: '本地离线模式说明',
        content:
          '# 欢迎使用 Kairo 本地版\n\n当前处于 **免登录离线模式**，你的任务、笔记、日程、快捷启动与专注记录都会保存在本地存储中。\n\n- 前往「设置 -> 账号与同步」可以导出或导入 JSON 数据备份。\n- 随时可以登录自托管服务端切换为云端跨端同步。',
        folder: 'Inbox',
        pinned: true,
        tags: ['本地版', '指南'],
        createdAt: created,
        updatedAt: created,
      },
      {
        id: createId('note'),
        title: '今日灵感便签',
        content: '记录今天的关键目标、会议要点或随手想法。',
        folder: 'Daily',
        pinned: false,
        tags: ['日常'],
        createdAt: created,
        updatedAt: created,
      },
    ],
    events: [
      {
        id: createId('event'),
        title: '深度专注时段',
        description: '处理核心待办任务，保持专注不受打扰',
        startAt: todayStart.toISOString(),
        endAt: todayEnd.toISOString(),
        allDay: false,
        color: '#2F7CF6',
        location: '本地工作台',
        createdAt: created,
        updatedAt: created,
      },
      {
        id: createId('event'),
        title: '每周复盘与备份检查',
        description: '回顾本周完成事项并导出本地 JSON 备份',
        startAt: tomorrowStart.toISOString(),
        endAt: tomorrowEnd.toISOString(),
        allDay: false,
        color: '#10B981',
        location: '',
        createdAt: created,
        updatedAt: created,
      },
    ],
    focusSessions: [
      {
        id: createId('focus'),
        taskId: null,
        mode: 'focus',
        durationMinutes: 25,
        completed: true,
        startedAt: focusStart,
        endedAt: created,
      },
    ],
    shortcuts: [
      {
        id: createId('shortcut'),
        title: 'Terminal',
        type: 'app',
        target: '/System/Applications/Utilities/Terminal.app',
        args: [],
        category: 'Dev',
        icon: 'terminal',
        platform: 'darwin',
        pinned: true,
        sortOrder: 0,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: createId('shortcut'),
        title: 'PowerShell',
        type: 'app',
        target: 'powershell.exe',
        args: [],
        category: 'Dev',
        icon: 'terminal',
        platform: 'win32',
        pinned: true,
        sortOrder: 1,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: createId('shortcut'),
        title: 'GitHub',
        type: 'url',
        target: 'https://github.com',
        args: [],
        category: 'Web',
        icon: 'globe',
        platform: 'all',
        pinned: true,
        sortOrder: 2,
        createdAt: created,
        updatedAt: created,
      },
    ],
    aiConfig: {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      systemPrompt: 'You are Kairo AI, a concise and helpful personal workbench assistant.',
      temperature: 0.7,
      hasApiKey: false,
      apiKeyPreview: null,
      apiKey: null,
      updatedAt: created,
    },
    conversations: [],
    messages: {},
  };
}

function normalizeData(raw: Partial<LocalStoreData> | null | undefined): LocalStoreData {
  const starter = createStarterData();
  if (!raw || typeof raw !== 'object') return starter;

  const pref = raw.preferences;
  const theme: ThemeMode = pref?.theme === 'dark' || pref?.theme === 'light' ? pref.theme : starter.preferences.theme;
  const preferences: UserPreferences = {
    theme,
    bentoLayout: pref?.bentoLayout ?? starter.preferences.bentoLayout,
    hiddenWidgets: Array.isArray(pref?.hiddenWidgets) ? pref.hiddenWidgets : starter.preferences.hiddenWidgets,
    background: pref?.background ?? starter.preferences.background,
    updatedAt: pref?.updatedAt ?? starter.preferences.updatedAt,
  };

  const rawAi = raw.aiConfig;
  const apiKey = typeof rawAi?.apiKey === 'string' && rawAi.apiKey.trim() ? rawAi.apiKey : null;
  const aiConfig: LocalAiConfig = {
    baseUrl: rawAi?.baseUrl ?? starter.aiConfig.baseUrl,
    model: rawAi?.model ?? starter.aiConfig.model,
    systemPrompt: rawAi?.systemPrompt ?? starter.aiConfig.systemPrompt,
    temperature: typeof rawAi?.temperature === 'number' ? rawAi.temperature : starter.aiConfig.temperature,
    apiKey,
    hasApiKey: Boolean(apiKey),
    apiKeyPreview: maskApiKey(apiKey),
    updatedAt: rawAi?.updatedAt ?? starter.aiConfig.updatedAt,
  };

  return {
    version: 1,
    preferences,
    tasks: Array.isArray(raw.tasks) ? raw.tasks : starter.tasks,
    notes: Array.isArray(raw.notes) ? raw.notes : starter.notes,
    events: Array.isArray(raw.events) ? raw.events : starter.events,
    focusSessions: Array.isArray(raw.focusSessions) ? raw.focusSessions : starter.focusSessions,
    shortcuts: Array.isArray(raw.shortcuts) ? raw.shortcuts : starter.shortcuts,
    aiConfig,
    conversations: Array.isArray(raw.conversations) ? raw.conversations : [],
    messages: raw.messages && typeof raw.messages === 'object' ? raw.messages : {},
  };
}

function readData(): LocalStoreData {
  try {
    const raw = localStorage.getItem(STORAGE_LOCAL_DATA);
    if (!raw) {
      const starter = createStarterData();
      writeData(starter);
      return starter;
    }
    return normalizeData(JSON.parse(raw) as Partial<LocalStoreData>);
  } catch {
    const starter = createStarterData();
    writeData(starter);
    return starter;
  }
}

function writeData(data: LocalStoreData): void {
  localStorage.setItem(STORAGE_LOCAL_DATA, JSON.stringify(data));
}

function toAiConfigView(cfg: LocalAiConfig): AiConfigView {
  return {
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    systemPrompt: cfg.systemPrompt,
    temperature: cfg.temperature,
    hasApiKey: Boolean(cfg.apiKey),
    apiKeyPreview: maskApiKey(cfg.apiKey),
    updatedAt: cfg.updatedAt,
  };
}

function computeFocusStats(sessions: FocusSession[]): FocusStats {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekAgo = startOfToday - 6 * 86_400_000;

  let todayMinutes = 0;
  let todayCount = 0;
  let weekMinutes = 0;
  let weekCount = 0;

  for (const session of sessions) {
    if (session.mode !== 'focus' || !session.completed) continue;
    const ts = new Date(session.endedAt).getTime();
    if (ts >= startOfToday) {
      todayMinutes += session.durationMinutes;
      todayCount += 1;
    }
    if (ts >= weekAgo) {
      weekMinutes += session.durationMinutes;
      weekCount += 1;
    }
  }

  return {
    todayMinutes,
    todayCount,
    weekMinutes,
    weekCount,
  };
}

export const localStore = {
  async getLayout(): Promise<UserPreferences> {
    return readData().preferences;
  },

  async updateLayout(payload: {
    theme?: ThemeMode;
    bentoLayout?: BentoLayouts;
    hiddenWidgets?: WidgetId[];
    background?: BackgroundConfig;
  }): Promise<UserPreferences> {
    const data = readData();
    data.preferences = {
      ...data.preferences,
      ...(payload.theme !== undefined ? { theme: payload.theme } : {}),
      ...(payload.bentoLayout !== undefined ? { bentoLayout: payload.bentoLayout } : {}),
      ...(payload.hiddenWidgets !== undefined ? { hiddenWidgets: payload.hiddenWidgets } : {}),
      ...(payload.background !== undefined ? { background: payload.background } : {}),
      updatedAt: nowIso(),
    };
    writeData(data);
    return data.preferences;
  },

  async getTasks(): Promise<TaskItem[]> {
    return [...readData().tasks].sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async createTask(payload: {
    title: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string | null;
    tags?: string[];
  }): Promise<TaskItem> {
    const data = readData();
    const ts = nowIso();
    const status = payload.status ?? 'todo';
    const item: TaskItem = {
      id: createId('task'),
      title: payload.title,
      description: payload.description ?? '',
      status,
      priority: payload.priority ?? 'medium',
      dueDate: payload.dueDate ?? null,
      tags: payload.tags ?? [],
      sortOrder: data.tasks.length,
      completedAt: status === 'done' ? ts : null,
      createdAt: ts,
      updatedAt: ts,
    };
    data.tasks.push(item);
    writeData(data);
    return item;
  },

  async updateTask(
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
  ): Promise<TaskItem> {
    const data = readData();
    const idx = data.tasks.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('任务不存在');
    const prev = data.tasks[idx];
    const ts = nowIso();
    let completedAt = prev.completedAt;
    if (payload.status !== undefined) {
      completedAt = payload.status === 'done' ? prev.completedAt ?? ts : null;
    }
    const updated: TaskItem = {
      ...prev,
      ...payload,
      completedAt,
      updatedAt: ts,
    };
    data.tasks[idx] = updated;
    writeData(data);
    return updated;
  },

  async deleteTask(id: string): Promise<{ ok: boolean }> {
    const data = readData();
    data.tasks = data.tasks.filter((t) => t.id !== id);
    writeData(data);
    return { ok: true };
  },

  async getNotes(params?: { q?: string; folder?: string }): Promise<NoteItem[]> {
    let notes = [...readData().notes];
    if (params?.folder) {
      notes = notes.filter((n) => n.folder === params.folder);
    }
    if (params?.q?.trim()) {
      const q = params.q.trim().toLowerCase();
      notes = notes.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    return notes.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  },

  async createNote(payload: {
    title: string;
    content?: string;
    folder?: string;
    tags?: string[];
    pinned?: boolean;
  }): Promise<NoteItem> {
    const data = readData();
    const ts = nowIso();
    const note: NoteItem = {
      id: createId('note'),
      title: payload.title || '未命名笔记',
      content: payload.content ?? '',
      folder: payload.folder ?? 'Inbox',
      tags: payload.tags ?? [],
      pinned: payload.pinned ?? false,
      createdAt: ts,
      updatedAt: ts,
    };
    data.notes.unshift(note);
    writeData(data);
    return note;
  },

  async updateNote(
    id: string,
    payload: Partial<{
      title: string;
      content: string;
      folder: string;
      tags: string[];
      pinned: boolean;
    }>,
  ): Promise<NoteItem> {
    const data = readData();
    const idx = data.notes.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('笔记不存在');
    const updated: NoteItem = {
      ...data.notes[idx],
      ...payload,
      updatedAt: nowIso(),
    };
    data.notes[idx] = updated;
    writeData(data);
    return updated;
  },

  async deleteNote(id: string): Promise<{ ok: boolean }> {
    const data = readData();
    data.notes = data.notes.filter((n) => n.id !== id);
    writeData(data);
    return { ok: true };
  },

  async getEvents(): Promise<CalendarEvent[]> {
    return [...readData().events].sort((a, b) => a.startAt.localeCompare(b.startAt));
  },

  async createEvent(payload: {
    title: string;
    description?: string;
    startAt: string;
    endAt: string;
    allDay?: boolean;
    color?: string;
    location?: string;
  }): Promise<CalendarEvent> {
    const data = readData();
    const ts = nowIso();
    const item: CalendarEvent = {
      id: createId('event'),
      title: payload.title,
      description: payload.description ?? '',
      startAt: payload.startAt,
      endAt: payload.endAt,
      allDay: payload.allDay ?? false,
      color: payload.color ?? '#2F7CF6',
      location: payload.location ?? '',
      createdAt: ts,
      updatedAt: ts,
    };
    data.events.push(item);
    writeData(data);
    return item;
  },

  async updateEvent(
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
  ): Promise<CalendarEvent> {
    const data = readData();
    const idx = data.events.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error('日程不存在');
    const updated: CalendarEvent = {
      ...data.events[idx],
      ...payload,
      updatedAt: nowIso(),
    };
    data.events[idx] = updated;
    writeData(data);
    return updated;
  },

  async deleteEvent(id: string): Promise<{ ok: boolean }> {
    const data = readData();
    data.events = data.events.filter((e) => e.id !== id);
    writeData(data);
    return { ok: true };
  },

  async getFocusSessions(): Promise<{ sessions: FocusSession[]; stats: FocusStats }> {
    const sessions = [...readData().focusSessions].sort((a, b) =>
      b.endedAt.localeCompare(a.endedAt),
    );
    return {
      sessions,
      stats: computeFocusStats(sessions),
    };
  },

  async createFocusSession(payload: {
    taskId?: string | null;
    mode: FocusMode;
    durationMinutes: number;
    completed?: boolean;
    startedAt: string;
    endedAt: string;
  }): Promise<FocusSession> {
    const data = readData();
    const session: FocusSession = {
      id: createId('focus'),
      taskId: payload.taskId ?? null,
      mode: payload.mode,
      durationMinutes: payload.durationMinutes,
      completed: payload.completed ?? true,
      startedAt: payload.startedAt,
      endedAt: payload.endedAt,
    };
    data.focusSessions.unshift(session);
    writeData(data);
    return session;
  },

  async getShortcuts(): Promise<ShortcutItem[]> {
    return [...readData().shortcuts].sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async createShortcut(payload: {
    title: string;
    type: ShortcutType;
    target: string;
    args?: string[];
    category?: string;
    icon?: string;
    platform?: PlatformType;
    pinned?: boolean;
  }): Promise<ShortcutItem> {
    const data = readData();
    const ts = nowIso();
    const item: ShortcutItem = {
      id: createId('shortcut'),
      title: payload.title,
      type: payload.type,
      target: payload.target,
      args: payload.args ?? [],
      category: payload.category ?? 'General',
      icon: payload.icon ?? 'link',
      platform: payload.platform ?? 'all',
      pinned: payload.pinned ?? false,
      sortOrder: data.shortcuts.length,
      createdAt: ts,
      updatedAt: ts,
    };
    data.shortcuts.push(item);
    writeData(data);
    return item;
  },

  async updateShortcut(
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
  ): Promise<ShortcutItem> {
    const data = readData();
    const idx = data.shortcuts.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('快捷方式不存在');
    const updated: ShortcutItem = {
      ...data.shortcuts[idx],
      ...payload,
      updatedAt: nowIso(),
    };
    data.shortcuts[idx] = updated;
    writeData(data);
    return updated;
  },

  async deleteShortcut(id: string): Promise<{ ok: boolean }> {
    const data = readData();
    data.shortcuts = data.shortcuts.filter((s) => s.id !== id);
    writeData(data);
    return { ok: true };
  },

  async getAiConfig(): Promise<AiConfigView> {
    return toAiConfigView(readData().aiConfig);
  },

  async updateAiConfig(payload: {
    baseUrl: string;
    apiKey?: string;
    model: string;
    systemPrompt?: string;
    temperature?: number;
  }): Promise<AiConfigView> {
    const data = readData();
    const nextApiKey =
      payload.apiKey === undefined
        ? data.aiConfig.apiKey
        : payload.apiKey.trim()
          ? payload.apiKey.trim()
          : null;

    data.aiConfig = {
      baseUrl: payload.baseUrl,
      model: payload.model,
      systemPrompt: payload.systemPrompt ?? data.aiConfig.systemPrompt,
      temperature: payload.temperature ?? data.aiConfig.temperature,
      apiKey: nextApiKey,
      hasApiKey: Boolean(nextApiKey),
      apiKeyPreview: maskApiKey(nextApiKey),
      updatedAt: nowIso(),
    };
    writeData(data);
    return toAiConfigView(data.aiConfig);
  },

  async getConversations(): Promise<AiConversation[]> {
    return [...readData().conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async createConversation(title?: string): Promise<AiConversation> {
    const data = readData();
    const ts = nowIso();
    const conv: AiConversation = {
      id: createId('conv'),
      title: title?.trim() || '新对话',
      createdAt: ts,
      updatedAt: ts,
    };
    data.conversations.unshift(conv);
    data.messages[conv.id] = [];
    writeData(data);
    return conv;
  },

  async getMessages(conversationId: string): Promise<AiMessage[]> {
    const list = readData().messages[conversationId] ?? [];
    return [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async deleteConversation(conversationId: string): Promise<{ ok: boolean }> {
    const data = readData();
    data.conversations = data.conversations.filter((c) => c.id !== conversationId);
    delete data.messages[conversationId];
    writeData(data);
    return { ok: true };
  },
};

export async function streamLocalAiChat(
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
  const data = readData();
  const userText = payload.message.trim();
  let conversationId = payload.conversationId;

  if (!conversationId || !data.conversations.some((c) => c.id === conversationId)) {
    const ts = nowIso();
    const conv: AiConversation = {
      id: createId('conv'),
      title: userText.slice(0, 28) || '新对话',
      createdAt: ts,
      updatedAt: ts,
    };
    data.conversations.unshift(conv);
    data.messages[conv.id] = [];
    conversationId = conv.id;
  }

  const userMsg: AiMessage = {
    id: createId('msg'),
    conversationId,
    role: 'user',
    content: userText,
    createdAt: nowIso(),
  };
  data.messages[conversationId] = [...(data.messages[conversationId] ?? []), userMsg];
  const convIdx = data.conversations.findIndex((c) => c.id === conversationId);
  if (convIdx !== -1) {
    data.conversations[convIdx] = { ...data.conversations[convIdx], updatedAt: nowIso() };
  }
  writeData(data);
  handlers.onMeta?.(conversationId);

  const cfg = data.aiConfig;
  if (!cfg.baseUrl?.trim() || !cfg.apiKey?.trim()) {
    handlers.onError?.('本地离线模式下请先前往「设置 -> AI 配置」填写兼容接口 Base URL 与 API Key');
    return;
  }

  let systemContent = cfg.systemPrompt || 'You are Kairo AI, a helpful personal workbench assistant.';
  if (payload.includeWorkbenchContext) {
    const openTasks = data.tasks
      .filter((t) => t.status !== 'done')
      .slice(0, 8)
      .map((t) => `- [${t.status}] ${t.title}`)
      .join('\n');
    const upcomingEvents = data.events
      .slice(0, 6)
      .map((e) => `- ${e.title} (${e.startAt})`)
      .join('\n');
    const noteTitles = data.notes
      .slice(0, 6)
      .map((n) => `- ${n.title}`)
      .join('\n');
    systemContent += `\n\nCurrent local workbench context:\nOpen tasks:\n${openTasks || '(none)'}\nEvents:\n${upcomingEvents || '(none)'}\nNotes:\n${noteTitles || '(none)'}`;
  }

  const history = (data.messages[conversationId] ?? []).slice(-16).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  try {
    const endpoint = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model || 'gpt-4o-mini',
        temperature: cfg.temperature ?? 0.7,
        stream: true,
        messages: [{ role: 'system', content: systemContent }, ...history],
      }),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      handlers.onError?.(`AI 请求失败 (${res.status}): ${errText || res.statusText}`);
      return;
    }

    if (!res.body) {
      handlers.onError?.('AI 接口未返回可读数据流');
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let assistantContent = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payloadText = line.slice(5).trim();
        if (!payloadText || payloadText === '[DONE]') continue;

        try {
          const parsed = JSON.parse(payloadText) as {
            choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
            error?: { message?: string };
          };
          if (parsed.error?.message) {
            handlers.onError?.(parsed.error.message);
            return;
          }
          const delta = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content;
          if (delta) {
            assistantContent += delta;
            handlers.onDelta?.(delta);
          }
        } catch {
          // Ignore malformed SSE fragments
        }
      }
    }

    const finalData = readData();
    const assistantMsg: AiMessage = {
      id: createId('msg'),
      conversationId,
      role: 'assistant',
      content: assistantContent,
      createdAt: nowIso(),
    };
    finalData.messages[conversationId] = [...(finalData.messages[conversationId] ?? []), assistantMsg];
    const targetIdx = finalData.conversations.findIndex((c) => c.id === conversationId);
    if (targetIdx !== -1) {
      finalData.conversations[targetIdx] = {
        ...finalData.conversations[targetIdx],
        updatedAt: nowIso(),
      };
    }
    writeData(finalData);
    handlers.onDone?.(conversationId, assistantMsg.id);
  } catch (err) {
    if (signal?.aborted) return;
    handlers.onError?.(err instanceof Error ? err.message : '本地 AI 请求异常');
  }
}

export function exportLocalDataJson(): string {
  return JSON.stringify(readData(), null, 2);
}

export function importLocalDataJson(rawJson: string): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('备份文件不是有效的 JSON 格式');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('备份文件结构无效');
  }

  const candidate = parsed as Partial<LocalStoreData>;
  if (candidate.version !== undefined && candidate.version !== 1) {
    throw new Error('不支持的备份文件版本');
  }

  const normalized = normalizeData(candidate);
  writeData(normalized);
}
