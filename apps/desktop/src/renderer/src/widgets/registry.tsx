import {
  WIDGET_CATALOG,
  type WidgetCategory,
  type WidgetId,
  type WidgetMeta,
  type WidgetPlacement,
  type WidgetSizeKey,
} from '@bentodesk/shared';
import {
  Bot,
  Calendar,
  CheckSquare,
  FileText,
  Music,
  Timer,
  Zap,
} from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import type { ClientPlatform } from '../lib/platform';
import { AiWidget } from '../components/widgets/AiWidget';
import { CalendarWidget } from '../components/widgets/CalendarWidget';
import { LauncherWidget } from '../components/widgets/LauncherWidget';
import { MusicWidget } from '../components/widgets/MusicWidget';
import { NotesWidget } from '../components/widgets/NotesWidget';
import { PomodoroWidget } from '../components/widgets/PomodoroWidget';
import { TasksWidget } from '../components/widgets/TasksWidget';

export interface WidgetRenderProps {
  platform: ClientPlatform;
  size: WidgetSizeKey;
}

export interface WidgetDefinition extends WidgetMeta {
  icon: ReactNode;
  accentGradient: string;
  render: ComponentType<WidgetRenderProps>;
}

const META_MAP = new Map<WidgetId, WidgetMeta>(WIDGET_CATALOG.map((w) => [w.id, w]));

function meta(id: WidgetId): WidgetMeta {
  return META_MAP.get(id)!;
}

export const WIDGET_CATEGORY_LABELS: Record<'all' | WidgetCategory, string> = {
  all: '全部',
  productivity: '效率',
  media: '媒体',
  tools: '工具',
  ai: 'AI',
};

export const WIDGET_PLACEMENT_LABELS: Record<WidgetPlacement, string> = {
  overview: '今日总览',
  shelf: '桌面小组件',
  floating: '全局悬浮',
};

/**
 * Extensible plugin-like widget registry.
 * Adding a new shelf widget (e.g. weather, system monitor, habits) only requires adding its
 * WidgetId to @bentodesk/shared with placement: 'shelf' and registering one entry here.
 */
export const WIDGET_REGISTRY: WidgetDefinition[] = [
  {
    ...meta('tasks'),
    icon: <CheckSquare className="h-4 w-4" />,
    accentGradient: 'from-zinc-700 to-zinc-900',
    render: () => <TasksWidget />,
  },
  {
    ...meta('calendar'),
    icon: <Calendar className="h-4 w-4" />,
    accentGradient: 'from-zinc-600 to-zinc-800',
    render: () => <CalendarWidget />,
  },
  {
    ...meta('music'),
    icon: <Music className="h-4 w-4" />,
    accentGradient: 'from-rose-400 to-sky-500',
    render: () => <MusicWidget />,
  },
  {
    ...meta('pomodoro'),
    icon: <Timer className="h-4 w-4" />,
    accentGradient: 'from-emerald-500 to-teal-600',
    render: ({ size }) => <PomodoroWidget size={size} />,
  },
  {
    ...meta('launcher'),
    icon: <Zap className="h-4 w-4" />,
    accentGradient: 'from-zinc-700 to-neutral-900',
    render: ({ platform, size }) => <LauncherWidget platform={platform} size={size} />,
  },
  {
    ...meta('notes'),
    icon: <FileText className="h-4 w-4" />,
    accentGradient: 'from-amber-500 to-orange-500',
    render: ({ size }) => <NotesWidget size={size} />,
  },
  {
    ...meta('ai'),
    icon: <Bot className="h-4 w-4" />,
    accentGradient: 'from-indigo-500 to-sky-500',
    render: ({ size }) => <AiWidget size={size} />,
  },
];

export const SHELF_WIDGET_REGISTRY: WidgetDefinition[] = WIDGET_REGISTRY.filter(
  (w) => w.placement === 'shelf',
);

const REGISTRY_MAP = new Map<WidgetId, WidgetDefinition>(WIDGET_REGISTRY.map((w) => [w.id, w]));

export function getWidgetDefinition(id: WidgetId): WidgetDefinition | undefined {
  return REGISTRY_MAP.get(id);
}
