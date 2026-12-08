import {
  Bot,
  Calendar,
  Check,
  CheckSquare,
  FileText,
  LayoutGrid,
  Pencil,
  Plus,
  Settings,
  Zap,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassTabs,
  type GlassTabOption,
} from '@/components/liquid-glass';
import { type ActiveView, useWorkbenchStore } from '../../stores/workbenchStore';

const DOCK_VIEW_IDS = new Set<ActiveView>(['dashboard', 'tasks', 'notes', 'calendar', 'launcher']);

export function FloatingDock() {
  const activeView = useWorkbenchStore((s) => s.activeView);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);
  const editLayoutMode = useWorkbenchStore((s) => s.editLayoutMode);
  const setEditLayoutMode = useWorkbenchStore((s) => s.setEditLayoutMode);
  const setWidgetGalleryOpen = useWorkbenchStore((s) => s.setWidgetGalleryOpen);
  const aiDrawerOpen = useWorkbenchStore((s) => s.aiDrawerOpen);
  const toggleAiDrawer = useWorkbenchStore((s) => s.toggleAiDrawer);

  const navOptions = useMemo<readonly GlassTabOption<ActiveView>[]>(
    () => [
      {
        value: 'dashboard',
        'aria-label': '桌面',
        icon: <LayoutGrid />,
        label: <span className="hidden sm:inline">桌面</span>,
      },
      {
        value: 'tasks',
        'aria-label': '待办',
        icon: <CheckSquare />,
        label: <span className="hidden sm:inline">待办</span>,
      },
      {
        value: 'notes',
        'aria-label': '笔记',
        icon: <FileText />,
        label: <span className="hidden sm:inline">笔记</span>,
      },
      {
        value: 'calendar',
        'aria-label': '日程',
        icon: <Calendar />,
        label: <span className="hidden sm:inline">日程</span>,
      },
      {
        value: 'launcher',
        'aria-label': '启动器',
        icon: <Zap />,
        label: <span className="hidden sm:inline">启动器</span>,
      },
    ],
    [],
  );

  const selectedNav = DOCK_VIEW_IDS.has(activeView) ? activeView : null;

  return (
    <nav className="app-no-drag fixed bottom-3.5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2">
      <GlassTabs
        aria-label="主导航"
        size="md"
        value={selectedNav}
        onValueChange={(next) => setActiveView(next)}
        options={navOptions}
        highlightClassName="bg-white shadow-xs dark:bg-neutral-700"
        className="border border-[var(--border-subtle)] !bg-white/85 shadow-[var(--chrome-shadow)] dark:!bg-neutral-900/82"
      />

      <GlassButtonGroup
        size="md"
        material="tinted"
        aria-label="工作台操作"
        className="bg-white/85 text-neutral-900 shadow-[var(--chrome-shadow)] dark:bg-neutral-900/82 dark:text-white"
      >
        <GlassButtonGroupItem
          reveal="小组件"
          onClick={() => setWidgetGalleryOpen(true)}
          title="打开小组件库"
          className="xl:[--glass-open:1]"
        >
          <Plus />
        </GlassButtonGroupItem>

        {activeView === 'dashboard' && (
          <GlassButtonGroupItem
            aria-label={editLayoutMode ? '完成布局调整' : '编辑桌面布局'}
            aria-pressed={editLayoutMode}
            onClick={() => setEditLayoutMode(!editLayoutMode)}
            title={editLayoutMode ? '完成布局调整' : '编辑桌面布局'}
            className={editLayoutMode ? 'text-[var(--accent)]' : ''}
          >
            {editLayoutMode ? <Check /> : <Pencil />}
          </GlassButtonGroupItem>
        )}

        <GlassButtonGroupSeparator />

        <GlassButtonGroupItem
          reveal="AI"
          aria-pressed={aiDrawerOpen}
          onClick={toggleAiDrawer}
          title="呼出 / 收起 AI 悬浮副驾"
          className={`xl:[--glass-open:1] ${aiDrawerOpen ? 'text-[var(--accent)]' : ''}`}
        >
          <Bot />
        </GlassButtonGroupItem>

        <GlassButtonGroupItem
          aria-label="系统设置"
          aria-pressed={activeView === 'settings'}
          onClick={() => setActiveView('settings')}
          title="系统设置"
          className={activeView === 'settings' ? 'text-[var(--accent)]' : ''}
        >
          <Settings />
        </GlassButtonGroupItem>
      </GlassButtonGroup>
    </nav>
  );
}
