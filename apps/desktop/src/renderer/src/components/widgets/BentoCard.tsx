import type { WidgetId, WidgetSizeKey } from '@bentodesk/shared';
import { ChevronLeft, ChevronRight, EyeOff, GripVertical, Maximize2 } from 'lucide-react';
import { createContext, type ReactNode, useContext } from 'react';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { WorkbenchCard } from '../layout/WorkbenchCard';

export interface ShelfItemContextValue {
  size: WidgetSizeKey;
  allowedSizes: WidgetSizeKey[];
  onChangeSize: (size: WidgetSizeKey) => void;
  canMovePrev: boolean;
  canMoveNext: boolean;
  onMove: (delta: -1 | 1) => void;
}

export const ShelfItemContext = createContext<ShelfItemContextValue | null>(null);

interface BentoCardProps {
  widgetId: WidgetId;
  title: string;
  icon: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  onExpand?: () => void;
  bare?: boolean;
  children: ReactNode;
}

export function BentoCard({
  widgetId,
  title,
  icon,
  badge,
  actions,
  onExpand,
  bare = false,
  children,
}: BentoCardProps) {
  const editLayoutMode = useWorkbenchStore((s) => s.editLayoutMode);
  const toggleWidgetVisibility = useWorkbenchStore((s) => s.toggleWidgetVisibility);
  const shelf = useContext(ShelfItemContext);

  const sizeSwitcher =
    shelf && shelf.allowedSizes.length > 1 ? (
      <div
        className={`liquid-segmented flex items-center text-[10px] transition-opacity ${
          editLayoutMode ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        {shelf.allowedSizes.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => shelf.onChangeSize(s)}
            title={`切换尺寸 ${s}`}
            className={`rounded-full px-1.5 py-0.5 font-medium transition ${
              shelf.size === s
                ? 'liquid-pill text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {s}
          </button>
        ))}
      </div>
    ) : null;

  const moveControls =
    editLayoutMode && shelf ? (
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          disabled={!shelf.canMovePrev}
          onClick={() => shelf.onMove(-1)}
          title="向前移动"
          className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
        >
          <ChevronLeft className="h-3 w-3" />
        </button>
        <button
          type="button"
          disabled={!shelf.canMoveNext}
          onClick={() => shelf.onMove(1)}
          title="向后移动"
          className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
        >
          <ChevronRight className="h-3 w-3" />
        </button>
      </div>
    ) : null;

  if (bare) {
    return (
      <WorkbenchCard
        className={`group relative flex h-full w-full flex-col overflow-hidden ${
          editLayoutMode ? 'ring-inset ring-2 ring-[var(--accent)]/35' : ''
        }`}
      >
        <div
          className={`bento-drag-handle absolute left-3 right-3 top-2 z-20 flex h-5 items-center justify-between transition-opacity ${
            editLayoutMode
              ? 'cursor-grab opacity-100 active:cursor-grabbing'
              : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
            <GripVertical className="h-3 w-3" />
          </span>
          <div className="flex items-center gap-1">
            {sizeSwitcher}
            {moveControls}
            {editLayoutMode && (
              <button
                type="button"
                onClick={() => void toggleWidgetVisibility(widgetId)}
                title="隐藏小组件"
                className="rounded-full bg-[var(--bg-elevated)] p-1 text-[var(--status-danger)] transition hover:bg-[var(--status-danger-bg)]"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </WorkbenchCard>
    );
  }

  return (
    <WorkbenchCard
      className={`group flex h-full w-full flex-col overflow-hidden ${
        editLayoutMode ? 'ring-inset ring-2 ring-[var(--accent)]/35' : ''
      }`}
    >
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 px-4 pt-1">
        <div
          className={`bento-drag-handle flex min-w-0 flex-1 items-center gap-2 ${
            editLayoutMode ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          {editLayoutMode && (
            <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
          )}
          <span className="shrink-0 text-[var(--text-secondary)]">{icon}</span>
          <span className="truncate text-xs font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </span>
          {!editLayoutMode && badge}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!editLayoutMode && actions}
          {sizeSwitcher}
          {moveControls}
          {onExpand && !editLayoutMode && (
            <button
              type="button"
              onClick={onExpand}
              title="展开完整视图"
              className="rounded-full p-1 text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover:opacity-100"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          )}
          {editLayoutMode && (
            <button
              type="button"
              onClick={() => void toggleWidgetVisibility(widgetId)}
              title="隐藏小组件"
              className="rounded-full p-1 text-[var(--status-danger)] transition hover:bg-[var(--status-danger-bg)]"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3.5 pt-0.5">{children}</div>
    </WorkbenchCard>
  );
}
