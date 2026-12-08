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
  type WidgetId,
} from '@bentodesk/shared';
import { create } from 'zustand';
import { api } from '../lib/api';

export type ActiveView =
  | 'dashboard'
  | 'tasks'
  | 'notes'
  | 'calendar'
  | 'launcher'
  | 'ai'
  | 'settings';

const STORAGE_BACKGROUND = 'bentodesk.background';

let layoutSaveTimer: ReturnType<typeof setTimeout> | null = null;
let backgroundSaveTimer: ReturnType<typeof setTimeout> | null = null;

function readCachedBackground(): BackgroundConfig {
  try {
    const raw = localStorage.getItem(STORAGE_BACKGROUND);
    if (!raw) return DEFAULT_BACKGROUND_CONFIG;
    return { ...DEFAULT_BACKGROUND_CONFIG, ...(JSON.parse(raw) as Partial<BackgroundConfig>) };
  } catch {
    return DEFAULT_BACKGROUND_CONFIG;
  }
}

function writeCachedBackground(bg: BackgroundConfig): void {
  try {
    localStorage.setItem(STORAGE_BACKGROUND, JSON.stringify(bg));
  } catch {
    // Ignore localStorage quota overflow for large images; backend still stores it
  }
}

function applyDocumentTheme(theme: ThemeMode): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('theme-light', theme === 'light');
  root.classList.toggle('dark', theme === 'dark');
}

function applyWindowVisuals(
  theme: ThemeMode,
  bg: BackgroundConfig,
  nativeGlassSupported: boolean,
): void {
  const root = document.documentElement;
  const wantsTransparent = bg.type === 'transparent';
  const useNativeGlass = wantsTransparent && nativeGlassSupported;
  const useCssGlass =
    (bg.type === 'image' && bg.imageUrl.trim().length > 0) ||
    (wantsTransparent && !nativeGlassSupported);

  root.classList.toggle('bg-native-glass', useNativeGlass);
  root.classList.toggle('bg-liquid-glass', useCssGlass);
  void window.workbench?.setWindowAppearance({ theme, nativeGlass: useNativeGlass });
}

const initialCachedBackground = readCachedBackground();
applyDocumentTheme('light');
applyWindowVisuals('light', initialCachedBackground, false);

interface WorkbenchState {
  activeView: ActiveView;
  editLayoutMode: boolean;
  commandPaletteOpen: boolean;
  widgetGalleryOpen: boolean;
  aiDrawerOpen: boolean;
  loading: boolean;
  nativeGlassSupported: boolean;
  theme: ThemeMode;
  bentoLayout: BentoLayouts;
  hiddenWidgets: WidgetId[];
  background: BackgroundConfig;
  tasks: TaskItem[];
  notes: NoteItem[];
  selectedNoteId: string | null;
  events: CalendarEvent[];
  focusSessions: FocusSession[];
  focusStats: FocusStats;
  shortcuts: ShortcutItem[];
  aiConfig: AiConfigView | null;
  conversations: AiConversation[];
  activeConversationId: string | null;
  messagesByConversation: Record<string, AiMessage[]>;

  setActiveView: (view: ActiveView) => void;
  openNoteInView: (noteId: string) => void;
  setSelectedNoteId: (noteId: string | null) => void;
  setEditLayoutMode: (editing: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setWidgetGalleryOpen: (open: boolean) => void;
  setAiDrawerOpen: (open: boolean) => void;
  toggleAiDrawer: () => void;

  loadAll: () => Promise<void>;
  resetStore: () => void;
  setNativeGlassSupported: (supported: boolean) => void;

  setTheme: (theme: ThemeMode) => Promise<void>;
  setBackground: (patch: Partial<BackgroundConfig>) => void;
  resetBackground: () => Promise<void>;
  updateBentoLayout: (nextLayout: BentoLayouts) => void;
  toggleWidgetVisibility: (id: WidgetId) => Promise<void>;
  resetDefaultLayout: () => Promise<void>;

  createTask: (payload: {
    title: string;
    description?: string;
    priority?: TaskPriority;
    dueDate?: string | null;
    tags?: string[];
  }) => Promise<TaskItem>;
  updateTask: (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      dueDate: string | null;
      tags: string[];
    }>,
  ) => Promise<TaskItem>;
  deleteTask: (id: string) => Promise<void>;

  createNote: (payload: {
    title: string;
    content?: string;
    folder?: string;
    tags?: string[];
    pinned?: boolean;
  }) => Promise<NoteItem>;
  updateNote: (
    id: string,
    payload: Partial<{
      title: string;
      content: string;
      folder: string;
      tags: string[];
      pinned: boolean;
    }>,
  ) => Promise<NoteItem>;
  deleteNote: (id: string) => Promise<void>;

  createEvent: (payload: {
    title: string;
    description?: string;
    startAt: string;
    endAt: string;
    allDay?: boolean;
    color?: string;
    location?: string;
  }) => Promise<CalendarEvent>;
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
  ) => Promise<CalendarEvent>;
  deleteEvent: (id: string) => Promise<void>;

  recordFocusSession: (payload: {
    taskId?: string | null;
    mode: FocusMode;
    durationMinutes: number;
    startedAt: string;
    endedAt: string;
  }) => Promise<void>;

  createShortcut: (payload: {
    title: string;
    type: ShortcutType;
    target: string;
    args?: string[];
    category?: string;
    icon?: string;
    platform?: PlatformType;
    pinned?: boolean;
  }) => Promise<ShortcutItem>;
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
    }>,
  ) => Promise<ShortcutItem>;
  deleteShortcut: (id: string) => Promise<void>;

  saveAiConfig: (payload: {
    baseUrl: string;
    apiKey?: string;
    model: string;
    systemPrompt?: string;
    temperature?: number;
  }) => Promise<AiConfigView>;
  selectConversation: (conversationId: string) => Promise<void>;
  createNewConversation: (title?: string) => Promise<AiConversation>;
  removeConversation: (conversationId: string) => Promise<void>;
  refreshConversationsAndMessages: (conversationId: string) => Promise<void>;
}

const EMPTY_STATS: FocusStats = {
  todayMinutes: 0,
  todayCount: 0,
  weekMinutes: 0,
  weekCount: 0,
};

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  activeView: 'dashboard',
  editLayoutMode: false,
  commandPaletteOpen: false,
  widgetGalleryOpen: false,
  aiDrawerOpen: false,
  loading: false,
  nativeGlassSupported: false,
  theme: 'light',
  bentoLayout: DEFAULT_BENTO_LAYOUTS,
  hiddenWidgets: DEFAULT_HIDDEN_WIDGETS,
  background: initialCachedBackground,
  tasks: [],
  notes: [],
  selectedNoteId: null,
  events: [],
  focusSessions: [],
  focusStats: EMPTY_STATS,
  shortcuts: [],
  aiConfig: null,
  conversations: [],
  activeConversationId: null,
  messagesByConversation: {},

  setActiveView: (view) => set({ activeView: view }),
  openNoteInView: (noteId) => set({ selectedNoteId: noteId, activeView: 'notes' }),
  setSelectedNoteId: (noteId) => set({ selectedNoteId: noteId }),
  setEditLayoutMode: (editing) => set({ editLayoutMode: editing }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setWidgetGalleryOpen: (open) => set({ widgetGalleryOpen: open }),
  setAiDrawerOpen: (open) => set({ aiDrawerOpen: open }),
  toggleAiDrawer: () => set((s) => ({ aiDrawerOpen: !s.aiDrawerOpen })),

  setNativeGlassSupported: (supported) => {
    set({ nativeGlassSupported: supported });
    applyWindowVisuals(get().theme, get().background, supported);
  },

  loadAll: async () => {
    set({ loading: true });
    try {
      const [layout, tasks, notes, events, focus, shortcuts, aiConfig, conversations] =
        await Promise.all([
          api.getLayout(),
          api.getTasks(),
          api.getNotes(),
          api.getEvents(),
          api.getFocusSessions(),
          api.getShortcuts(),
          api.getAiConfig(),
          api.getConversations(),
        ]);

      applyDocumentTheme(layout.theme);

      const firstConvId = conversations[0]?.id ?? null;
      let initialMessages: Record<string, AiMessage[]> = {};
      if (firstConvId) {
        const msgs = await api.getMessages(firstConvId);
        initialMessages = { [firstConvId]: msgs };
      }

      const resolvedBackground = layout.background ?? DEFAULT_BACKGROUND_CONFIG;
      writeCachedBackground(resolvedBackground);
      applyWindowVisuals(layout.theme, resolvedBackground, get().nativeGlassSupported);

      set({
        loading: false,
        theme: layout.theme,
        bentoLayout: layout.bentoLayout,
        hiddenWidgets: layout.hiddenWidgets,
        background: resolvedBackground,
        tasks,
        notes,
        events,
        focusSessions: focus.sessions,
        focusStats: focus.stats,
        shortcuts,
        aiConfig,
        conversations,
        activeConversationId: firstConvId,
        messagesByConversation: initialMessages,
      });
    } catch {
      set({ loading: false });
    }
  },

  resetStore: () => {
    applyDocumentTheme('light');
    applyWindowVisuals('light', DEFAULT_BACKGROUND_CONFIG, get().nativeGlassSupported);
    set({
      activeView: 'dashboard',
      theme: 'light',
      editLayoutMode: false,
      commandPaletteOpen: false,
      widgetGalleryOpen: false,
      aiDrawerOpen: false,
      tasks: [],
      notes: [],
      selectedNoteId: null,
      events: [],
      focusSessions: [],
      focusStats: EMPTY_STATS,
      shortcuts: [],
      aiConfig: null,
      conversations: [],
      activeConversationId: null,
      messagesByConversation: {},
    });
  },

  setTheme: async (theme) => {
    applyDocumentTheme(theme);
    applyWindowVisuals(theme, get().background, get().nativeGlassSupported);
    set({ theme });
    await api.updateLayout({ theme });
  },

  setBackground: (patch) => {
    const next: BackgroundConfig = { ...get().background, ...patch };
    applyWindowVisuals(get().theme, next, get().nativeGlassSupported);
    set({ background: next });
    writeCachedBackground(next);
    if (backgroundSaveTimer) clearTimeout(backgroundSaveTimer);
    backgroundSaveTimer = setTimeout(() => {
      void api.updateLayout({ background: next });
    }, 300);
  },

  resetBackground: async () => {
    applyWindowVisuals(get().theme, DEFAULT_BACKGROUND_CONFIG, get().nativeGlassSupported);
    set({ background: DEFAULT_BACKGROUND_CONFIG });
    writeCachedBackground(DEFAULT_BACKGROUND_CONFIG);
    await api.updateLayout({ background: DEFAULT_BACKGROUND_CONFIG });
  },

  updateBentoLayout: (nextLayout) => {
    set({ bentoLayout: nextLayout });
    if (layoutSaveTimer) clearTimeout(layoutSaveTimer);
    layoutSaveTimer = setTimeout(() => {
      void api.updateLayout({ bentoLayout: nextLayout });
    }, 350);
  },

  toggleWidgetVisibility: async (id) => {
    const current = get().hiddenWidgets;
    const next = current.includes(id) ? current.filter((w) => w !== id) : [...current, id];
    set({ hiddenWidgets: next });
    await api.updateLayout({ hiddenWidgets: next });
  },

  resetDefaultLayout: async () => {
    set({ bentoLayout: DEFAULT_BENTO_LAYOUTS, hiddenWidgets: DEFAULT_HIDDEN_WIDGETS });
    await api.updateLayout({
      bentoLayout: DEFAULT_BENTO_LAYOUTS,
      hiddenWidgets: DEFAULT_HIDDEN_WIDGETS,
    });
  },

  createTask: async (payload) => {
    const created = await api.createTask(payload);
    set((s) => ({ tasks: [created, ...s.tasks] }));
    return created;
  },

  updateTask: async (id, payload) => {
    const prevTasks = get().tasks;
    const nowIso = new Date().toISOString();
    set((s) => ({
      tasks: s.tasks.map((t) => {
        if (t.id !== id) return t;
        const nextStatus = payload.status ?? t.status;
        const completedAt =
          payload.status !== undefined
            ? payload.status === 'done'
              ? nowIso
              : null
            : t.completedAt;
        return {
          ...t,
          ...payload,
          status: nextStatus,
          completedAt,
          updatedAt: nowIso,
        };
      }),
    }));

    try {
      const updated = await api.updateTask(id, payload);
      set((s) => ({
        tasks: s.tasks.map((t) => (t.id === id ? updated : t)),
      }));
      return updated;
    } catch (err) {
      set({ tasks: prevTasks });
      throw err;
    }
  },

  deleteTask: async (id) => {
    const prevTasks = get().tasks;
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
    try {
      await api.deleteTask(id);
    } catch (err) {
      set({ tasks: prevTasks });
      throw err;
    }
  },

  createNote: async (payload) => {
    const created = await api.createNote(payload);
    set((s) => ({ notes: [created, ...s.notes] }));
    return created;
  },

  updateNote: async (id, payload) => {
    const updated = await api.updateNote(id, payload);
    set((s) => ({
      notes: s.notes.map((n) => (n.id === id ? updated : n)),
    }));
    return updated;
  },

  deleteNote: async (id) => {
    await api.deleteNote(id);
    set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
  },

  createEvent: async (payload) => {
    const created = await api.createEvent(payload);
    set((s) => ({
      events: [...s.events, created].sort((a, b) => a.startAt.localeCompare(b.startAt)),
    }));
    return created;
  },

  updateEvent: async (id, payload) => {
    const updated = await api.updateEvent(id, payload);
    set((s) => ({
      events: s.events
        .map((e) => (e.id === id ? updated : e))
        .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    }));
    return updated;
  },

  deleteEvent: async (id) => {
    await api.deleteEvent(id);
    set((s) => ({ events: s.events.filter((e) => e.id !== id) }));
  },

  recordFocusSession: async (payload) => {
    await api.createFocusSession({ ...payload, completed: true });
    const latest = await api.getFocusSessions();
    set({ focusSessions: latest.sessions, focusStats: latest.stats });
  },

  createShortcut: async (payload) => {
    const created = await api.createShortcut(payload);
    set((s) => ({ shortcuts: [...s.shortcuts, created] }));
    return created;
  },

  updateShortcut: async (id, payload) => {
    const updated = await api.updateShortcut(id, payload);
    set((s) => ({
      shortcuts: s.shortcuts.map((sc) => (sc.id === id ? updated : sc)),
    }));
    return updated;
  },

  deleteShortcut: async (id) => {
    await api.deleteShortcut(id);
    set((s) => ({ shortcuts: s.shortcuts.filter((sc) => sc.id !== id) }));
  },

  saveAiConfig: async (payload) => {
    const updated = await api.updateAiConfig(payload);
    set({ aiConfig: updated });
    return updated;
  },

  selectConversation: async (conversationId) => {
    set({ activeConversationId: conversationId });
    if (!get().messagesByConversation[conversationId]) {
      const msgs = await api.getMessages(conversationId);
      set((s) => ({
        messagesByConversation: {
          ...s.messagesByConversation,
          [conversationId]: msgs,
        },
      }));
    }
  },

  createNewConversation: async (title) => {
    const conv = await api.createConversation(title);
    set((s) => ({
      conversations: [conv, ...s.conversations],
      activeConversationId: conv.id,
      messagesByConversation: {
        ...s.messagesByConversation,
        [conv.id]: [],
      },
    }));
    return conv;
  },

  removeConversation: async (conversationId) => {
    await api.deleteConversation(conversationId);
    set((s) => {
      const nextConvs = s.conversations.filter((c) => c.id !== conversationId);
      const nextMsgs = { ...s.messagesByConversation };
      delete nextMsgs[conversationId];
      const nextActive =
        s.activeConversationId === conversationId ? (nextConvs[0]?.id ?? null) : s.activeConversationId;
      return {
        conversations: nextConvs,
        messagesByConversation: nextMsgs,
        activeConversationId: nextActive,
      };
    });
  },

  refreshConversationsAndMessages: async (conversationId) => {
    const [convs, msgs] = await Promise.all([
      api.getConversations(),
      api.getMessages(conversationId),
    ]);
    set((s) => ({
      conversations: convs,
      activeConversationId: conversationId,
      messagesByConversation: {
        ...s.messagesByConversation,
        [conversationId]: msgs,
      },
    }));
  },
}));
