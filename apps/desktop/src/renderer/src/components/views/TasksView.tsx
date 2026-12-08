import type { TaskItem, TaskPriority, TaskStatus } from '@bentodesk/shared';
import { motion } from 'framer-motion';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatRelativeDateTime } from '../../lib/date';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import {
  TaskCompletionOverlay,
  useDoneTabCatchControls,
  useTaskCompletionFlights,
} from '../widgets/TaskCompletionEffect';
import { ConfirmDialog } from '../layout/ConfirmDialog';

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  urgent: 'priority-badge-urgent',
  high: 'priority-badge-high',
  medium: 'priority-badge-medium',
  low: 'priority-badge-low',
};

const PRIORITY_DOT: Record<TaskPriority, string> = {
  urgent: 'priority-dot-urgent',
  high: 'priority-dot-high',
  medium: 'priority-dot-medium',
  low: 'priority-dot-low',
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  urgent: '紧急',
  high: '高',
  medium: '中',
  low: '低',
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
};

export function TasksView() {
  const tasks = useWorkbenchStore((s) => s.tasks);
  const createTask = useWorkbenchStore((s) => s.createTask);
  const updateTask = useWorkbenchStore((s) => s.updateTask);
  const deleteTask = useWorkbenchStore((s) => s.deleteTask);

  const [filter, setFilter] = useState<'all' | TaskStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [pendingDeleteTask, setPendingDeleteTask] = useState<TaskItem | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const doneTabRef = useRef<HTMLButtonElement>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const commitTaskDone = useCallback(
    (taskId: string) => updateTask(taskId, { status: 'done' }),
    [updateTask],
  );
  const { flights, completingIds, doneTabPulse, triggerComplete } =
    useTaskCompletionFlights(commitTaskDone);
  const doneTabControls = useDoneTabCatchControls(doneTabPulse);

  const handleToggleTask = (task: TaskItem, sourceEl: HTMLElement | null) => {
    if (task.status === 'done') {
      void updateTask(task.id, { status: 'todo' });
      return;
    }
    triggerComplete(task, sourceEl, doneTabRef.current);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filter !== 'all' && t.status !== filter) return false;
      if (q && !`${t.title} ${t.description} ${t.tags.join(' ')}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, filter, search]);

  const selected: TaskItem | null = useMemo(
    () => tasks.find((t) => t.id === selectedId) ?? filtered[0] ?? null,
    [tasks, selectedId, filtered],
  );

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (selected) {
      setDraftTitle(selected.title);
      setDraftDescription(selected.description);
    } else {
      setDraftTitle('');
      setDraftDescription('');
    }
  }, [selected?.id]);

  const scheduleTextUpdate = (taskId: string, nextTitle: string, nextDescription: string) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      const trimmedTitle = nextTitle.trim();
      void updateTask(taskId, {
        ...(trimmedTitle ? { title: trimmedTitle } : {}),
        description: nextDescription,
      });
    }, 400);
  };

  const flushTextUpdate = (task: TaskItem) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const trimmedTitle = draftTitle.trim() || task.title;
    if (trimmedTitle !== task.title || draftDescription !== task.description) {
      void updateTask(task.id, {
        title: trimmedTitle,
        description: draftDescription,
      });
    }
  };

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    setNewTitle('');
    const created = await createTask({ title, priority: newPriority });
    setSelectedId(created.id);
  };

  return (
    <div className="flex h-full gap-4 p-4">
      <div className="liquid-glass flex min-w-0 flex-1 flex-col p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="liquid-segmented flex items-center gap-1 text-xs">
            {(['all', 'todo', 'in_progress', 'done'] as const).map((st) =>
              st === 'done' ? (
                <motion.button
                  key={st}
                  ref={doneTabRef}
                  type="button"
                  animate={doneTabControls}
                  onClick={() => setFilter(st)}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    filter === st
                      ? 'liquid-pill text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  {STATUS_LABEL[st]}
                </motion.button>
              ) : (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilter(st)}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    filter === st
                      ? 'liquid-pill text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  {st === 'all' ? '全部' : STATUS_LABEL[st]}
                </button>
              ),
            )}
          </div>

          <div className="liquid-input flex items-center gap-2 rounded-full px-3 py-1.5">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="筛选任务..."
              className="w-40 bg-transparent text-xs outline-none"
            />
          </div>
        </div>

        <form onSubmit={handleAdd} className="mb-3 flex gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="新增待办事项..."
            className="liquid-input flex-1 rounded-xl px-3 py-2 text-xs"
          />
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
            className="liquid-input rounded-xl px-2.5 py-2 text-xs"
          >
            <option value="low">低优先级</option>
            <option value="medium">中优先级</option>
            <option value="high">高优先级</option>
            <option value="urgent">紧急</option>
          </select>
          <button
            type="submit"
            className="liquid-btn-primary inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            添加
          </button>
        </form>

        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-0.5 pr-1">
          {filtered.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
              <span>{search.trim() ? '没有找到匹配的待办事项' : '当前分类暂无待办任务'}</span>
            </div>
          ) : (
            filtered.map((task) => {
            const isDone = task.status === 'done';
            const isActive = selected?.id === task.id;
            const isCompleting = completingIds.has(task.id);
            return (
              <div
                key={task.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(task.id, el);
                  else rowRefs.current.delete(task.id);
                }}
                onClick={() => setSelectedId(task.id)}
                className={`group/item liquid-subcard flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs transition-opacity ${
                  isActive ? 'liquid-subcard-active' : ''
                } ${isCompleting ? 'pointer-events-none opacity-0' : ''}`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleTask(task, rowRefs.current.get(task.id) ?? null);
                  }}
                  aria-label={isDone ? '标为未完成' : '标为已完成'}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                    isDone
                      ? 'animate-tactile-pop border-emerald-500 bg-emerald-500 text-white'
                      : 'border-[var(--border-strong)] hover:border-[var(--accent)]'
                  }`}
                >
                  {isDone && <Check className="h-3 w-3" />}
                </button>
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${PRIORITY_DOT[task.priority]}`} />
                <span
                  className={`min-w-0 flex-1 truncate font-medium ${
                    isDone ? 'text-[var(--text-muted)] line-through' : ''
                  }`}
                >
                  {task.title}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] ${
                    PRIORITY_BADGE[task.priority]
                  } ${isDone ? 'opacity-55' : ''}`}
                >
                  {PRIORITY_LABEL[task.priority]}
                </span>
                <span className="liquid-pill rounded-full px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                  {STATUS_LABEL[task.status]}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDeleteTask(task);
                  }}
                  aria-label="删除待办"
                  title="删除待办"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] group-hover/item:opacity-100 focus-visible:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
          )}
        </div>
      </div>

      {/* Detail panel */}
      <div className="liquid-glass w-80 shrink-0 p-4">
        {selected ? (
          <div className="flex h-full flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">任务详情</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    handleToggleTask(selected, rowRefs.current.get(selected.id) ?? null)
                  }
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    selected.status === 'done'
                      ? 'bg-[var(--status-success-bg)] text-[var(--status-success)]'
                      : 'liquid-pill text-[var(--text-primary)]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  {selected.status === 'done' ? '已完成' : '标记完成'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDeleteTask(selected)}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  删除
                </button>
              </div>
            </div>

            <input
              type="text"
              value={draftTitle}
              onChange={(e) => {
                const next = e.target.value;
                setDraftTitle(next);
                scheduleTextUpdate(selected.id, next, draftDescription);
              }}
              onBlur={() => flushTextUpdate(selected)}
              className="liquid-input rounded-xl px-3 py-2 text-sm font-medium"
            />

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">状态</label>
                <select
                  value={selected.status}
                  onChange={(e) =>
                    void updateTask(selected.id, { status: e.target.value as TaskStatus })
                  }
                  className="liquid-input w-full rounded-xl px-2 py-1.5"
                >
                  <option value="todo">待办</option>
                  <option value="in_progress">进行中</option>
                  <option value="done">已完成</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">优先级</label>
                <select
                  value={selected.priority}
                  onChange={(e) =>
                    void updateTask(selected.id, { priority: e.target.value as TaskPriority })
                  }
                  className="liquid-input w-full rounded-xl px-2 py-1.5"
                >
                  <option value="low">低</option>
                  <option value="medium">中</option>
                  <option value="high">高</option>
                  <option value="urgent">紧急</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">截止日期</label>
              <input
                type="date"
                value={selected.dueDate ? selected.dueDate.slice(0, 10) : ''}
                onChange={(e) =>
                  void updateTask(selected.id, {
                    dueDate: e.target.value ? new Date(`${e.target.value}T18:00:00`).toISOString() : null,
                  })
                }
                className="liquid-input w-full rounded-xl px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">备注说明</label>
              <textarea
                value={draftDescription}
                onChange={(e) => {
                  const next = e.target.value;
                  setDraftDescription(next);
                  scheduleTextUpdate(selected.id, draftTitle, next);
                }}
                onBlur={() => flushTextUpdate(selected)}
                placeholder="补充任务细节、步骤或链接..."
                className="liquid-input flex-1 resize-none rounded-xl p-3 text-xs leading-relaxed"
              />
            </div>

            <div className="text-[11px] text-[var(--text-muted)]">
              更新于 {formatRelativeDateTime(selected.updatedAt)}
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
            选择或新建一条待办任务
          </div>
        )}
      </div>
      <TaskCompletionOverlay flights={flights} />
      <ConfirmDialog
        open={pendingDeleteTask !== null}
        title="确认删除待办？"
        description={pendingDeleteTask ? `「${pendingDeleteTask.title}」删除后无法恢复。` : ''}
        confirmLabel="确认删除"
        destructive
        onCancel={() => setPendingDeleteTask(null)}
        onConfirm={() => {
          if (pendingDeleteTask) {
            void deleteTask(pendingDeleteTask.id);
            setPendingDeleteTask(null);
          }
        }}
      />
    </div>
  );
}
