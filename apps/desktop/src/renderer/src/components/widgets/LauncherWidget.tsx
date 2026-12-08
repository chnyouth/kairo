import type { ShortcutItem, WidgetSizeKey } from '@bentodesk/shared';
import { AppWindow, Globe, Terminal, Zap } from 'lucide-react';
import { useState } from 'react';
import { type ClientPlatform, executeShortcut, isShortcutCompatible } from '../../lib/platform';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { BentoCard } from './BentoCard';

interface LauncherWidgetProps {
  platform: ClientPlatform;
  size?: WidgetSizeKey;
}

function ShortcutTypeIcon({ type }: { type: ShortcutItem['type'] }) {
  if (type === 'url') return <Globe className="h-3.5 w-3.5 text-[var(--status-info)]" />;
  if (type === 'app') return <AppWindow className="h-3.5 w-3.5 text-[var(--status-warning)]" />;
  return <Terminal className="h-3.5 w-3.5 text-[var(--status-success)]" />;
}

export function LauncherWidget({ platform, size = 'S' }: LauncherWidgetProps) {
  const shortcuts = useWorkbenchStore((s) => s.shortcuts);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);
  const [feedback, setFeedback] = useState<string | null>(null);

  const visibleShortcuts = shortcuts.filter(
    (sc) => sc.pinned && isShortcutCompatible(sc.platform, platform.os),
  );

  const handleRun = async (item: ShortcutItem) => {
    const res = await executeShortcut(item);
    if (!res.ok) {
      setFeedback(res.error ?? '执行失败');
    } else if (res.output) {
      setFeedback(`${item.title}: ${res.output.slice(0, 80)}`);
    } else {
      setFeedback(`已启动 ${item.title}`);
    }
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <BentoCard
      widgetId="launcher"
      title="快捷入口"
      icon={<Zap className="h-3.5 w-3.5" />}
      onExpand={() => setActiveView('launcher')}
      badge={
        feedback ? (
          <span className="truncate text-[10px] text-[var(--status-success)]">{feedback}</span>
        ) : undefined
      }
    >
      {visibleShortcuts.length === 0 ? (
        <div className="py-6 text-center text-xs text-[var(--text-muted)]">
          暂无适配当前系统的固定入口，点击右上角展开添加
        </div>
      ) : (
        <div
          className={`grid ${
            size === 'M'
              ? 'grid-cols-2 gap-2 sm:grid-cols-3'
              : visibleShortcuts.length > 3
                ? 'grid-cols-2 gap-1.5'
                : 'grid-cols-1 gap-1.5'
          }`}
        >
          {visibleShortcuts.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void handleRun(item)}
              className="liquid-subcard flex items-center gap-2 px-2.5 py-1.5 text-left"
            >
              <span className="liquid-pill flex h-7 w-7 shrink-0 items-center justify-center rounded-xl">
                <ShortcutTypeIcon type={item.type} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                  {item.title}
                </div>
                <div className="truncate text-[10px] text-[var(--text-muted)]">
                  {item.category}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </BentoCard>
  );
}
