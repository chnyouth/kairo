import type { WidgetCategory } from '@bentodesk/shared';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import {
  WIDGET_CATEGORY_LABELS,
  WIDGET_PLACEMENT_LABELS,
  WIDGET_REGISTRY,
} from '../../widgets/registry';

export function WidgetGallery() {
  const open = useWorkbenchStore((s) => s.widgetGalleryOpen);
  const setOpen = useWorkbenchStore((s) => s.setWidgetGalleryOpen);
  const hiddenWidgets = useWorkbenchStore((s) => s.hiddenWidgets);
  const toggleWidgetVisibility = useWorkbenchStore((s) => s.toggleWidgetVisibility);
  const resetDefaultLayout = useWorkbenchStore((s) => s.resetDefaultLayout);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);

  const [category, setCategory] = useState<'all' | WidgetCategory>('all');
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  const filtered = WIDGET_REGISTRY.filter(
    (w) => category === 'all' || w.category === category,
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-6"
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={
              reduceMotion
                ? { opacity: 0, transition: { duration: 0.13 } }
                : {
                    opacity: 0,
                    scale: 0.96,
                    y: 4,
                    transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] },
                  }
            }
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: 'center' }}
            className="liquid-modal flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden p-5"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="liquid-divider flex items-center justify-between border-b pb-3.5">
          <div>
            <h2 className="text-sm font-semibold">小组件库</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              自由开启、隐藏桌面小组件，后续新增功能模块均会注册在此
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void resetDefaultLayout()}
              className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              恢复默认桌面
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="liquid-pill rounded-full p-1.5 text-[var(--text-secondary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="my-3 flex flex-wrap gap-1.5">
          {(['all', 'productivity', 'media', 'tools', 'ai'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                category === cat
                  ? 'liquid-pill-active'
                  : 'liquid-pill text-[var(--text-secondary)]'
              }`}
            >
              {WIDGET_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          {filtered.map((widget) => {
            const enabled = !hiddenWidgets.includes(widget.id);
            return (
              <div
                key={widget.id}
                className="liquid-subcard flex items-center justify-between gap-3 p-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${widget.accentGradient} text-white shadow-md`}
                  >
                    {widget.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold">{widget.title}</span>
                      <span className="shrink-0 rounded-full bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] text-[var(--text-muted)]">
                        {WIDGET_PLACEMENT_LABELS[widget.placement]}
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                      {widget.description}
                    </div>
                    {widget.placement === 'shelf' && (
                      <div className="mt-1 flex items-center gap-1">
                        {widget.allowedSizes.map((sz) => (
                          <span
                            key={sz}
                            className="rounded-md bg-[var(--bg-surface)] px-1.5 py-0.2 text-[9px] font-medium text-[var(--text-secondary)]"
                          >
                            {sz}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveView('dashboard');
                    void toggleWidgetVisibility(widget.id);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                    enabled
                      ? 'liquid-pill text-[var(--status-success)]'
                      : 'liquid-btn-primary'
                  }`}
                >
                  {enabled ? (
                    <>
                      <Check className="h-3 w-3" />
                      已启用
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" />
                      添加
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
