import type { TaskItem, TaskPriority } from '@bentodesk/shared';
import { motion } from 'framer-motion';
import { Check, CheckSquare, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useMemo, useRef, useState } from 'react';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { BentoCard } from './BentoCard';
import {
  TaskCompletionOverlay,
  useDoneTabCatchControls,
  useTaskCompletionFlights,
} from './TaskCompletionEffect';
import { ConfirmDialog } from '../layout/ConfirmDialog';

const PRIORITY_DOT: Record<TaskPriority, string> = {
  urgent: 'priority-dot-urgent',
  high: 'priority-dot-high',
  medium: 'priority-dot-medium',
  low: 'priority-dot-low',
};

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  urgent: 'priority-badge-urgent',
  high: 'priority-badge-high',
  medium: 'priority-badge-medium',
  low: 'priority-badge-low',
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  urgent: '紧急',
  high: '高',
  medium: '中',
  low: '低',
};

export function TasksWidget() {
  const tasks = useWorkbenchStore((s) => s.tasks);
  const createTask = useWorkbenchStore((s) => s.createTask);
  const updateTask = useWorkbenchStore((s) => s.updateTask);
  const deleteTask = useWorkbenchStore((s) => s.deleteTask);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);

  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [pendingDeleteTask, setPendingDeleteTask] = useState<TaskItem | null>(null);

  const doneTabRef = useRef<HTMLButtonElement>(null);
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

  const openCount = useMemo(() => tasks.filter((t) => t.status !== 'done').length, [tasks]);
  const visibleTasks = useMemo(
    () =>
      tasks.filter((t) => (tab === 'open' ? t.status !== 'done' : t.status === 'done')),
    [tasks, tab],
  );

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setTitle('');
    setShowAdd(false);
    await createTask({ title: trimmed, priority });
  };

  return (
    <BentoCard
      widgetId="tasks"
      title="待办任务"
      icon={<CheckSquare className="h-3.5 w-3.5" />}
      badge={
        <span className="tabular-nums rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
          {openCount}
        </span>
      }
      onExpand={() => setActiveView('tasks')}
      actions={
        <div className="flex items-center gap-1">
          <div className="liquid-segmented flex items-center text-[10px]">
            <button
              type="button"
              onClick={() => setTab('open')}
              className={`rounded-full px-2 py-0.5 font-medium transition ${
                tab === 'open' ? 'liquid-pill text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
              }`}
            >
              待办
            </button>
            <motion.button
              ref={doneTabRef}
              type="button"
              animate={doneTabControls}
              onClick={() => setTab('done')}
              className={`rounded-full px-2 py-0.5 font-medium transition ${
                tab === 'done' ? 'liquid-pill text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
              }`}
            >
              完成
            </motion.button>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            title="新建待办"
            className={`rounded-full p-1 transition ${
              showAdd ? 'liquid-pill-active' : 'liquid-pill text-[var(--text-secondary)]'
            }`}
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      }
    >
      {showAdd && (
        <form onSubmit={handleAdd} className="mb-2.5 flex gap-1.5">
          <input
            autoFocus
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="输入待办标题，回车添加..."
            className="liquid-input min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-xs"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="liquid-input rounded-xl px-2 py-1 text-[11px] text-[var(--text-secondary)]"
          >
            <option value="low">低</option>
            <option value="medium">中</option>
            <option value="high">高</option>
            <option value="urgent">紧急</option>
          </select>
          <button
            type="submit"
            className="liquid-btn-primary rounded-xl px-2.5 text-xs font-medium"
          >
            添加
          </button>
        </form>
      )}

      <div className="space-y-1.5">
        {visibleTasks.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            {tab === 'open' ? '暂无待办，点击右上角 + 添加' : '暂无已完成任务'}
          </div>
        ) : (
          visibleTasks.map((task) => {
            const isDone = task.status === 'done';
            const isCompleting = completingIds.has(task.id);
            return (
              <div
                key={task.id}
                data-task-row
                className={`group/item liquid-subcard flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition-opacity ${
                  isCompleting ? 'pointer-events-none opacity-0' : ''
                }`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    const row = e.currentTarget.closest('[data-task-row]') as HTMLElement | null;
                    handleToggleTask(task, row);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      const row = e.currentTarget.closest('[data-task-row]') as HTMLElement | null;
                      handleToggleTask(task, row);
                    }
                  }}
                  title={isDone ? '点击恢复为待办' : '点击标记完成'}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-0.5"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const row = e.currentTarget.closest('[data-task-row]') as HTMLElement | null;
                      handleToggleTask(task, row);
                    }}
                    aria-label={isDone ? '标为未完成' : '标为已完成'}
                    className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition ${
                      isDone
                        ? 'animate-tactile-pop border-emerald-500 bg-emerald-500 text-white'
                        : 'border-[var(--border-strong)] group-hover/item:border-[var(--accent)]'
                    }`}
                  >
                    {isDone && <Check className="h-2.5 w-2.5" />}
                  </button>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${PRIORITY_DOT[task.priority]}`} />
                  <span
                    className={`min-w-0 flex-1 truncate ${
                      isDone ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {task.title}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ${
                      PRIORITY_BADGE[task.priority]
                    } ${isDone ? 'opacity-55' : ''}`}
                  >
                    {PRIORITY_LABEL[task.priority]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDeleteTask(task)}
                  aria-label="删除待办"
                  title="删除待办"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] opacity-0 transition hover:bg-rose-500/12 hover:text-rose-500 group-hover/item:opacity-100 focus-visible:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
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
    </BentoCard>
  );
}
