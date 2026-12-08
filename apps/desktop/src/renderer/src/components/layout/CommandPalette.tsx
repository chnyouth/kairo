import {
  Bot,
  Calendar,
  CheckSquare,
  FileText,
  LayoutGrid,
  Music,
  Plus,
  Search,
  Settings,
  Zap,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { type ClientPlatform, executeShortcut, isShortcutCompatible } from '../../lib/platform';
import { useMediaStore } from '../../stores/mediaStore';
import { type ActiveView, useWorkbenchStore } from '../../stores/workbenchStore';

interface CommandPaletteProps {
  platform: ClientPlatform;
}

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  run: () => void | Promise<void>;
}

export function CommandPalette({ platform }: CommandPaletteProps) {
  const open = useWorkbenchStore((s) => s.commandPaletteOpen);
  const setOpen = useWorkbenchStore((s) => s.setCommandPaletteOpen);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);
  const openNoteInView = useWorkbenchStore((s) => s.openNoteInView);
  const editLayoutMode = useWorkbenchStore((s) => s.editLayoutMode);
  const setEditLayoutMode = useWorkbenchStore((s) => s.setEditLayoutMode);
  const setWidgetGalleryOpen = useWorkbenchStore((s) => s.setWidgetGalleryOpen);
  const toggleAiDrawer = useWorkbenchStore((s) => s.toggleAiDrawer);
  const tasks = useWorkbenchStore((s) => s.tasks);
  const notes = useWorkbenchStore((s) => s.notes);
  const shortcuts = useWorkbenchStore((s) => s.shortcuts);

  const mediaPlaying = useMediaStore((s) => s.playing);
  const toggleMedia = useMediaStore((s) => s.togglePlay);
  const selectAmbient = useMediaStore((s) => s.selectAmbient);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useWorkbenchStore.getState().commandPaletteOpen);
      } else if (e.key === 'Escape' && useWorkbenchStore.getState().commandPaletteOpen) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const navItems: Array<{ view: ActiveView; label: string; icon: ReactNode }> = [
      { view: 'dashboard', label: '切换到小组件桌面主页', icon: <LayoutGrid className="h-4 w-4 text-[var(--status-info)]" /> },
      { view: 'tasks', label: '打开待办任务管理', icon: <CheckSquare className="h-4 w-4 text-[var(--status-success)]" /> },
      { view: 'notes', label: '打开笔记与 Markdown 工作区', icon: <FileText className="h-4 w-4 text-[var(--status-warning)]" /> },
      { view: 'calendar', label: '打开日程与专注统计', icon: <Calendar className="h-4 w-4 text-[var(--status-info)]" /> },
      { view: 'launcher', label: '打开快捷入口与命令启动器', icon: <Zap className="h-4 w-4 text-[var(--status-warning)]" /> },
      { view: 'ai', label: '打开完整 AI 助手工作区', icon: <Bot className="h-4 w-4 text-[var(--accent)]" /> },
      { view: 'settings', label: '打开工作台与壁纸设置', icon: <Settings className="h-4 w-4 text-[var(--text-secondary)]" /> },
    ];

    const list: PaletteAction[] = [
      {
        id: 'open-widget-gallery',
        group: '工作台动作',
        label: '打开小组件库（添加 / 管理桌面小组件）',
        icon: <Plus className="h-4 w-4 text-[var(--status-info)]" />,
        run: () => setWidgetGalleryOpen(true),
      },
      {
        id: 'toggle-ai-drawer',
        group: '工作台动作',
        label: '呼出 / 收起右侧 AI 悬浮副驾',
        icon: <Bot className="h-4 w-4 text-[var(--accent)]" />,
        run: () => toggleAiDrawer(),
      },
      {
        id: 'toggle-music',
        group: '媒体控制',
        label: mediaPlaying ? '暂停当前音乐 / 白噪音' : '播放音乐 / 专注声景',
        icon: <Music className="h-4 w-4 text-[var(--status-info)]" />,
        run: () => toggleMedia(),
      },
      {
        id: 'play-rain',
        group: '媒体控制',
        label: '开启「夜雨沙沙」专注白噪音',
        icon: <Music className="h-4 w-4 text-[var(--status-info)]" />,
        run: () => selectAmbient('rain'),
      },
      {
        id: 'toggle-edit-layout',
        group: '工作台动作',
        label: editLayoutMode ? '退出桌面小组件排序模式' : '整理桌面小组件顺序与尺寸',
        icon: <LayoutGrid className="h-4 w-4 text-[var(--status-info)]" />,
        run: () => {
          setActiveView('dashboard');
          setEditLayoutMode(!editLayoutMode);
        },
      },
      ...navItems.map((nav) => ({
        id: `nav-${nav.view}`,
        group: '页面导航',
        label: nav.label,
        icon: nav.icon,
        run: () => setActiveView(nav.view),
      })),
      ...shortcuts
        .filter((sc) => isShortcutCompatible(sc.platform, platform.os))
        .map((sc) => ({
          id: `shortcut-${sc.id}`,
          group: '快捷启动',
          label: sc.title,
          hint: `${sc.type.toUpperCase()} · ${sc.target}`,
          icon: <Zap className="h-4 w-4 text-[var(--status-warning)]" />,
          run: () => void executeShortcut(sc),
        })),
      ...tasks
        .filter((t) => t.status !== 'done')
        .slice(0, 12)
        .map((t) => ({
          id: `task-${t.id}`,
          group: '待办任务',
          label: t.title,
          hint: t.priority,
          icon: <CheckSquare className="h-4 w-4 text-[var(--status-success)]" />,
          run: () => setActiveView('tasks'),
        })),
      ...notes.slice(0, 12).map((n) => ({
        id: `note-${n.id}`,
        group: '笔记',
        label: n.title,
        hint: n.folder,
        icon: <FileText className="h-4 w-4 text-[var(--status-info)]" />,
        run: () => openNoteInView(n.id),
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 16);
    return list
      .filter((item) =>
        `${item.label} ${item.hint ?? ''} ${item.group}`.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [
    editLayoutMode,
    mediaPlaying,
    notes,
    platform.os,
    query,
    selectAmbient,
    setActiveView,
    setEditLayoutMode,
    setWidgetGalleryOpen,
    shortcuts,
    tasks,
    toggleAiDrawer,
    toggleMedia,
  ]);

  if (!open) return null;

  const triggerSelected = async (index: number) => {
    const target = actions[index];
    if (!target) return;
    setOpen(false);
    await target.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 pt-20"
      onClick={() => setOpen(false)}
    >
      <div
        className="liquid-modal w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="liquid-divider flex items-center gap-2.5 border-b px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--accent)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(actions.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                void triggerSelected(selectedIndex);
              }
            }}
            placeholder={`搜索小组件、快捷入口、任务、笔记或控制音乐... (${platform.modKey}K)`}
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          <kbd className="liquid-pill rounded-full px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {actions.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              没有匹配的命令或工作台项目
            </div>
          ) : (
            actions.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void triggerSelected(idx)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs ${
                  idx === selectedIndex
                    ? 'liquid-subcard text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                {item.hint && (
                  <span className="max-w-44 truncate text-[10px] text-[var(--text-muted)]">
                    {item.hint}
                  </span>
                )}
                <span className="liquid-pill shrink-0 rounded-full px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
