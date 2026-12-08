import {
  type BentoLayoutItem,
  type BentoLayouts,
  DEFAULT_BENTO_LAYOUTS,
  WIDGET_SIZE_DIMENSIONS,
  type WidgetId,
  type WidgetSizeKey,
} from '@bentodesk/shared';
import { Check, Eye, LayoutGrid, Pencil, Plus, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ClientPlatform } from '../../lib/platform';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import {
  SHELF_WIDGET_REGISTRY,
  type WidgetDefinition,
  WIDGET_REGISTRY,
} from '../../widgets/registry';
import { ShelfItemContext } from '../widgets/BentoCard';
import { TodayOverview } from './TodayOverview';

interface BentoDashboardProps {
  platform: ClientPlatform;
}

interface ShelfEntry {
  def: WidgetDefinition;
  size: WidgetSizeKey;
}

const SHELF_IDS = new Set<WidgetId>(SHELF_WIDGET_REGISTRY.map((w) => w.id));
const SHELF_DEF_MAP = new Map<WidgetId, WidgetDefinition>(
  SHELF_WIDGET_REGISTRY.map((w) => [w.id, w]),
);
const NON_SHELF_IDS: WidgetId[] = WIDGET_REGISTRY.filter((w) => w.placement !== 'shelf').map(
  (w) => w.id,
);

const SIZE_CLASS_MAP: Record<WidgetSizeKey, string> = {
  S: 'col-span-1 row-span-1',
  M: 'col-span-1 sm:col-span-2 row-span-1',
  L: 'col-span-1 sm:col-span-2 row-span-2',
};

function resolveWidgetSize(item: BentoLayoutItem | undefined, def: WidgetDefinition): WidgetSizeKey {
  if (item) {
    if (item.w === 1 && item.h === 1 && def.allowedSizes.includes('S')) return 'S';
    if (item.w === 2 && item.h === 1 && def.allowedSizes.includes('M')) return 'M';
    if (item.w === 2 && item.h === 2 && def.allowedSizes.includes('L')) return 'L';
  }
  return def.defaultSize;
}

function buildOrderedShelfEntries(savedLg: BentoLayoutItem[]): ShelfEntry[] {
  const seen = new Set<WidgetId>();
  const ordered: ShelfEntry[] = [];

  for (const item of savedLg) {
    if (!SHELF_IDS.has(item.i) || seen.has(item.i)) continue;
    const def = SHELF_DEF_MAP.get(item.i);
    if (!def) continue;
    seen.add(item.i);
    ordered.push({ def, size: resolveWidgetSize(item, def) });
  }

  // Append newly registered shelf widgets or fallback defaults
  for (const def of SHELF_WIDGET_REGISTRY) {
    if (seen.has(def.id)) continue;
    const fallbackItem = DEFAULT_BENTO_LAYOUTS.lg.find((d) => d.i === def.id);
    ordered.push({ def, size: resolveWidgetSize(fallbackItem, def) });
  }

  return ordered;
}

function serializeShelfToLayouts(entries: ShelfEntry[]): BentoLayouts {
  const nonShelfItems: BentoLayoutItem[] = NON_SHELF_IDS.map((id, idx) => ({
    i: id,
    x: idx,
    y: 0,
    w: 2,
    h: 1,
  }));

  const shelfItems: BentoLayoutItem[] = entries.map((entry, idx) => {
    const dim = WIDGET_SIZE_DIMENSIONS[entry.size];
    return {
      i: entry.def.id,
      x: idx,
      y: 0,
      w: dim.w,
      h: dim.h,
    };
  });

  const all = [...nonShelfItems, ...shelfItems];
  return {
    lg: all,
    md: all.map((item) => ({ ...item })),
    sm: all.map((item) => ({ ...item })),
  };
}

export function BentoDashboard({ platform }: BentoDashboardProps) {
  const bentoLayout = useWorkbenchStore((s) => s.bentoLayout);
  const hiddenWidgets = useWorkbenchStore((s) => s.hiddenWidgets);
  const editLayoutMode = useWorkbenchStore((s) => s.editLayoutMode);
  const setEditLayoutMode = useWorkbenchStore((s) => s.setEditLayoutMode);
  const updateBentoLayout = useWorkbenchStore((s) => s.updateBentoLayout);
  const toggleWidgetVisibility = useWorkbenchStore((s) => s.toggleWidgetVisibility);
  const resetDefaultLayout = useWorkbenchStore((s) => s.resetDefaultLayout);
  const setWidgetGalleryOpen = useWorkbenchStore((s) => s.setWidgetGalleryOpen);

  const [draggingId, setDraggingId] = useState<WidgetId | null>(null);
  const [dragOverId, setDragOverId] = useState<WidgetId | null>(null);

  const allShelfEntries = useMemo(
    () => buildOrderedShelfEntries(bentoLayout.lg ?? []),
    [bentoLayout.lg],
  );

  const hiddenSet = useMemo(() => new Set<WidgetId>(hiddenWidgets), [hiddenWidgets]);
  const visibleShelfEntries = useMemo(
    () => allShelfEntries.filter((entry) => !hiddenSet.has(entry.def.id)),
    [allShelfEntries, hiddenSet],
  );
  const hiddenShelfEntries = useMemo(
    () => allShelfEntries.filter((entry) => hiddenSet.has(entry.def.id)),
    [allShelfEntries, hiddenSet],
  );

  const changeWidgetSize = (id: WidgetId, nextSize: WidgetSizeKey) => {
    const nextEntries = allShelfEntries.map((entry) =>
      entry.def.id === id ? { ...entry, size: nextSize } : entry,
    );
    updateBentoLayout(serializeShelfToLayouts(nextEntries));
  };

  const moveVisibleWidget = (id: WidgetId, delta: -1 | 1) => {
    const visibleIds = visibleShelfEntries.map((e) => e.def.id);
    const currentVisibleIdx = visibleIds.indexOf(id);
    const targetVisibleIdx = currentVisibleIdx + delta;
    if (
      currentVisibleIdx < 0 ||
      targetVisibleIdx < 0 ||
      targetVisibleIdx >= visibleIds.length
    ) {
      return;
    }

    const fromAllIdx = allShelfEntries.findIndex((e) => e.def.id === id);
    const targetId = visibleIds[targetVisibleIdx];
    const toAllIdx = allShelfEntries.findIndex((e) => e.def.id === targetId);
    if (fromAllIdx < 0 || toAllIdx < 0) return;

    const next = [...allShelfEntries];
    const [moved] = next.splice(fromAllIdx, 1);
    next.splice(toAllIdx, 0, moved);
    updateBentoLayout(serializeShelfToLayouts(next));
  };

  const reorderByDrop = (fromId: WidgetId, toId: WidgetId) => {
    if (fromId === toId) return;
    const fromIdx = allShelfEntries.findIndex((e) => e.def.id === fromId);
    const toIdx = allShelfEntries.findIndex((e) => e.def.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;

    const next = [...allShelfEntries];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    updateBentoLayout(serializeShelfToLayouts(next));
  };

  return (
    <div className="h-full w-full overflow-y-auto overscroll-contain px-5 pb-32 pt-2 [contain:layout_style] sm:px-8">
      <div className="mx-auto max-w-[1280px] space-y-7">
        {/* Layer 1: Fixed Today Overview */}
        <TodayOverview />

        {/* Layer 2: Preset-Size Standard Widget Shelf */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="hero-date-header flex items-center gap-2">
                <LayoutGrid className="h-4 w-4 text-[var(--text-secondary)]" />
                <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  小组件
                </h2>
                <span className="tabular-nums glass-floating-pill rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {visibleShelfEntries.length}
                </span>
              </div>

              {editLayoutMode && (
                <span className="hero-date-header text-xs text-[var(--text-muted)]">
                  拖动卡片调整顺序，或右上角切换 S / M / L 标准尺寸
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {editLayoutMode &&
                hiddenShelfEntries.map((entry) => (
                  <button
                    key={entry.def.id}
                    type="button"
                    onClick={() => void toggleWidgetVisibility(entry.def.id)}
                    className="liquid-pill glass-floating-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Eye className="h-3 w-3" />
                    添加 {entry.def.title}
                  </button>
                ))}

              <button
                type="button"
                onClick={() => setEditLayoutMode(!editLayoutMode)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  editLayoutMode
                    ? 'liquid-pill-active'
                    : 'liquid-pill glass-floating-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {editLayoutMode ? (
                  <>
                    <Check className="h-3 w-3" />
                    完成整理
                  </>
                ) : (
                  <>
                    <Pencil className="h-3 w-3" />
                    整理组件
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setWidgetGalleryOpen(true)}
                className="liquid-pill glass-floating-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-[var(--text-primary)]"
              >
                <Plus className="h-3 w-3" />
                小组件库
              </button>

              {editLayoutMode && (
                <button
                  type="button"
                  onClick={() => void resetDefaultLayout()}
                  className="liquid-pill glass-floating-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] text-[var(--text-secondary)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  重置默认
                </button>
              )}
            </div>
          </div>

          {visibleShelfEntries.length === 0 ? (
            <div className="liquid-glass flex h-44 flex-col items-center justify-center gap-3 text-xs text-[var(--text-muted)]">
              <span>小组件区当前为空，可以从组件库添加工具卡片</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setWidgetGalleryOpen(true)}
                  className="liquid-pill rounded-full px-4 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  打开小组件库
                </button>
                <button
                  type="button"
                  onClick={() => void resetDefaultLayout()}
                  className="liquid-btn-primary rounded-full px-4 py-1.5 text-xs font-medium"
                >
                  恢复默认布局
                </button>
              </div>
            </div>
          ) : (
            <div className="grid auto-rows-[216px] grid-flow-dense grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {visibleShelfEntries.map((entry, idx) => {
                const WidgetComponent = entry.def.render;
                const isDragging = draggingId === entry.def.id;
                const isDropTarget = dragOverId === entry.def.id && draggingId !== entry.def.id;

                return (
                  <div
                    key={entry.def.id}
                    draggable={editLayoutMode}
                    onDragStart={(e) => {
                      if (!editLayoutMode) return;
                      setDraggingId(entry.def.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', entry.def.id);
                    }}
                    onDragOver={(e) => {
                      if (!editLayoutMode || !draggingId || draggingId === entry.def.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverId !== entry.def.id) {
                        setDragOverId(entry.def.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverId === entry.def.id) {
                        setDragOverId(null);
                      }
                    }}
                    onDrop={(e) => {
                      if (!editLayoutMode) return;
                      e.preventDefault();
                      const sourceId = (draggingId ?? e.dataTransfer.getData('text/plain')) as WidgetId;
                      if (sourceId && SHELF_IDS.has(sourceId)) {
                        reorderByDrop(sourceId, entry.def.id);
                      }
                      setDraggingId(null);
                      setDragOverId(null);
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverId(null);
                    }}
                    className={`${SIZE_CLASS_MAP[entry.size]} min-h-0 rounded-[26px] transition-[transform,opacity] duration-150 ${
                      isDragging ? 'scale-[0.98] opacity-55' : ''
                    } ${isDropTarget ? 'ring-inset ring-2 ring-[var(--accent)]' : ''}`}
                  >
                    <ShelfItemContext.Provider
                      value={{
                        size: entry.size,
                        allowedSizes: entry.def.allowedSizes,
                        onChangeSize: (nextSize) => changeWidgetSize(entry.def.id, nextSize),
                        canMovePrev: idx > 0,
                        canMoveNext: idx < visibleShelfEntries.length - 1,
                        onMove: (delta) => moveVisibleWidget(entry.def.id, delta),
                      }}
                    >
                      <WidgetComponent platform={platform} size={entry.size} />
                    </ShelfItemContext.Provider>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
