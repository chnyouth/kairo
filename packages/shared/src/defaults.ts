import type {
  BackgroundConfig,
  BackgroundPresetId,
  BentoLayouts,
  WidgetCategory,
  WidgetId,
  WidgetPlacement,
  WidgetSizeKey,
} from './types.js';

export const WIDGET_SIZE_DIMENSIONS: Record<WidgetSizeKey, { w: number; h: number; label: string }> = {
  S: { w: 1, h: 1, label: 'S' },
  M: { w: 2, h: 1, label: 'M' },
  L: { w: 2, h: 2, label: 'L' },
};

export interface WidgetMeta {
  id: WidgetId;
  title: string;
  description: string;
  category: WidgetCategory;
  placement: WidgetPlacement;
  defaultSize: WidgetSizeKey;
  allowedSizes: WidgetSizeKey[];
  minW: number;
  minH: number;
}

export const WIDGET_CATALOG: WidgetMeta[] = [
  {
    id: 'tasks',
    title: '待办任务',
    description: '固定在今日总览左栏的任务清单与优先级跟踪',
    category: 'productivity',
    placement: 'overview',
    defaultSize: 'M',
    allowedSizes: ['M'],
    minW: 2,
    minH: 1,
  },
  {
    id: 'calendar',
    title: '日程安排',
    description: '固定在今日总览右栏的今日日程时间轴与预告',
    category: 'productivity',
    placement: 'overview',
    defaultSize: 'M',
    allowedSizes: ['M'],
    minW: 2,
    minH: 1,
  },
  {
    id: 'music',
    title: '音乐与白噪音',
    description: '跨页面常驻右下角的悬浮播放器，支持紧凑/展开切换与专注声景',
    category: 'media',
    placement: 'floating',
    defaultSize: 'M',
    allowedSizes: ['M'],
    minW: 2,
    minH: 1,
  },
  {
    id: 'pomodoro',
    title: '专注番茄钟',
    description: '专注计时与每日专注统计',
    category: 'productivity',
    placement: 'shelf',
    defaultSize: 'S',
    allowedSizes: ['S', 'M'],
    minW: 1,
    minH: 1,
  },
  {
    id: 'launcher',
    title: '快捷入口',
    description: '书签、本地应用与常用命令启动器',
    category: 'tools',
    placement: 'shelf',
    defaultSize: 'S',
    allowedSizes: ['S', 'M'],
    minW: 1,
    minH: 1,
  },
  {
    id: 'notes',
    title: '速记与文档',
    description: '置顶笔记与 Markdown 速览',
    category: 'productivity',
    placement: 'shelf',
    defaultSize: 'M',
    allowedSizes: ['S', 'M', 'L'],
    minW: 1,
    minH: 1,
  },
  {
    id: 'ai',
    title: 'AI 助手',
    description: 'OpenAI 兼容协议流式助手',
    category: 'ai',
    placement: 'shelf',
    defaultSize: 'M',
    allowedSizes: ['M', 'L'],
    minW: 2,
    minH: 1,
  },
];

export const DEFAULT_HIDDEN_WIDGETS: WidgetId[] = ['ai'];

export const DEFAULT_BENTO_LAYOUTS: BentoLayouts = {
  lg: [
    { i: 'tasks', x: 0, y: 0, w: 2, h: 1 },
    { i: 'calendar', x: 1, y: 0, w: 2, h: 1 },
    { i: 'music', x: 2, y: 0, w: 2, h: 1 },
    { i: 'pomodoro', x: 0, y: 0, w: 1, h: 1 },
    { i: 'launcher', x: 1, y: 0, w: 1, h: 1 },
    { i: 'notes', x: 2, y: 0, w: 2, h: 1 },
    { i: 'ai', x: 3, y: 0, w: 2, h: 1 },
  ],
  md: [
    { i: 'tasks', x: 0, y: 0, w: 2, h: 1 },
    { i: 'calendar', x: 1, y: 0, w: 2, h: 1 },
    { i: 'music', x: 2, y: 0, w: 2, h: 1 },
    { i: 'pomodoro', x: 0, y: 0, w: 1, h: 1 },
    { i: 'launcher', x: 1, y: 0, w: 1, h: 1 },
    { i: 'notes', x: 2, y: 0, w: 2, h: 1 },
    { i: 'ai', x: 3, y: 0, w: 2, h: 1 },
  ],
  sm: [
    { i: 'tasks', x: 0, y: 0, w: 2, h: 1 },
    { i: 'calendar', x: 1, y: 0, w: 2, h: 1 },
    { i: 'music', x: 2, y: 0, w: 2, h: 1 },
    { i: 'pomodoro', x: 0, y: 0, w: 1, h: 1 },
    { i: 'launcher', x: 1, y: 0, w: 1, h: 1 },
    { i: 'notes', x: 2, y: 0, w: 2, h: 1 },
    { i: 'ai', x: 3, y: 0, w: 2, h: 1 },
  ],
};

export const ALL_WIDGET_IDS: WidgetId[] = WIDGET_CATALOG.map((w) => w.id);

export interface BackgroundPreset {
  id: BackgroundPresetId;
  name: string;
  darkCss: string;
  lightCss: string;
  previewCss: string;
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'aurora',
    name: '极光深海',
    darkCss:
      'radial-gradient(1100px 680px at 8% -5%, rgba(10, 132, 255, 0.32), transparent 60%), radial-gradient(900px 620px at 92% 8%, rgba(94, 92, 230, 0.28), transparent 58%), radial-gradient(960px 640px at 52% 108%, rgba(56, 189, 248, 0.2), transparent 62%), linear-gradient(145deg, #070b14 0%, #0d1526 50%, #090e1a 100%)',
    lightCss:
      'radial-gradient(1100px 680px at 10% -5%, rgba(56, 189, 248, 0.36), transparent 60%), radial-gradient(920px 620px at 90% 6%, rgba(129, 140, 248, 0.3), transparent 58%), radial-gradient(980px 640px at 50% 108%, rgba(56, 189, 248, 0.2), transparent 62%), linear-gradient(145deg, #e7f0fc 0%, #eef4ff 50%, #e4ecfa 100%)',
    previewCss:
      'radial-gradient(circle at 20% 20%, #0a84ff, transparent 55%), radial-gradient(circle at 80% 30%, #5e5ce6, transparent 55%), linear-gradient(135deg, #091122, #10203d)',
  },
  {
    id: 'tahoe',
    name: 'Tahoe 天际',
    darkCss:
      'radial-gradient(1000px 650px at 15% 10%, rgba(14, 165, 233, 0.36), transparent 60%), radial-gradient(880px 620px at 85% 80%, rgba(34, 211, 238, 0.26), transparent 58%), linear-gradient(155deg, #06131f 0%, #0b2438 55%, #081828 100%)',
    lightCss:
      'radial-gradient(1000px 650px at 15% 10%, rgba(14, 165, 233, 0.32), transparent 60%), radial-gradient(880px 620px at 85% 80%, rgba(34, 211, 238, 0.28), transparent 58%), linear-gradient(155deg, #dff2fe 0%, #eaf7ff 55%, #d6ecfb 100%)',
    previewCss:
      'radial-gradient(circle at 25% 25%, #38bdf8, transparent 55%), radial-gradient(circle at 80% 80%, #22d3ee, transparent 55%), linear-gradient(135deg, #0a2540, #0d3b5e)',
  },
  {
    id: 'sunset',
    name: '绯红暮光',
    darkCss:
      'radial-gradient(1000px 650px at 15% 15%, rgba(244, 63, 94, 0.32), transparent 58%), radial-gradient(920px 620px at 85% 20%, rgba(249, 115, 22, 0.28), transparent 58%), radial-gradient(900px 620px at 50% 100%, rgba(168, 85, 247, 0.24), transparent 60%), linear-gradient(145deg, #170a14 0%, #25101d 50%, #140c1e 100%)',
    lightCss:
      'radial-gradient(1000px 650px at 15% 15%, rgba(251, 113, 133, 0.32), transparent 58%), radial-gradient(920px 620px at 85% 20%, rgba(253, 186, 116, 0.34), transparent 58%), linear-gradient(145deg, #fff1f2 0%, #fff7ed 50%, #fdf2f8 100%)',
    previewCss:
      'radial-gradient(circle at 25% 25%, #fb7185, transparent 55%), radial-gradient(circle at 80% 30%, #fb923c, transparent 55%), linear-gradient(135deg, #2b1020, #3b1725)',
  },
  {
    id: 'emerald',
    name: '翡翠林雾',
    darkCss:
      'radial-gradient(1050px 650px at 20% 10%, rgba(16, 185, 129, 0.3), transparent 58%), radial-gradient(900px 600px at 85% 85%, rgba(20, 184, 166, 0.28), transparent 58%), linear-gradient(150deg, #061411 0%, #0a241e 50%, #071815 100%)',
    lightCss:
      'radial-gradient(1050px 650px at 20% 10%, rgba(52, 211, 153, 0.28), transparent 58%), radial-gradient(900px 600px at 85% 85%, rgba(45, 212, 191, 0.26), transparent 58%), linear-gradient(150deg, #e6faf3 0%, #ecfdf8 50%, #dff5ee 100%)',
    previewCss:
      'radial-gradient(circle at 25% 25%, #34d399, transparent 55%), radial-gradient(circle at 80% 80%, #2dd4bf, transparent 55%), linear-gradient(135deg, #07221b, #0e362b)',
  },
  {
    id: 'nebula',
    name: '紫韵星云',
    darkCss:
      'radial-gradient(1000px 650px at 18% 12%, rgba(168, 85, 247, 0.34), transparent 58%), radial-gradient(900px 620px at 86% 80%, rgba(236, 72, 153, 0.24), transparent 58%), linear-gradient(145deg, #10091d 0%, #1c1033 50%, #0f0a1d 100%)',
    lightCss:
      'radial-gradient(1000px 650px at 18% 12%, rgba(192, 132, 252, 0.3), transparent 58%), radial-gradient(900px 620px at 86% 80%, rgba(244, 114, 182, 0.24), transparent 58%), linear-gradient(145deg, #f5f0ff 0%, #faf5ff 50%, #fdf2f8 100%)',
    previewCss:
      'radial-gradient(circle at 25% 25%, #a855f7, transparent 55%), radial-gradient(circle at 80% 80%, #ec4899, transparent 55%), linear-gradient(135deg, #1b0f33, #2b1447)',
  },
  {
    id: 'silver',
    name: '极简素灰',
    darkCss: '#111113',
    lightCss: '#f3f3f4',
    previewCss: 'linear-gradient(135deg, #f3f3f4, #e4e4e7)',
  },
];

export const DEFAULT_BACKGROUND_CONFIG: BackgroundConfig = {
  type: 'preset',
  presetId: 'silver',
  solidColor: '#f3f3f4',
  imageUrl: '',
  blur: 0,
  dim: 0,
};
