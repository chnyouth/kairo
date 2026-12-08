import type { TaskItem, TaskPriority } from '@bentodesk/shared';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  Clock,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatShortDate, formatTime, toDateKey } from '../../lib/date';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import {
  TaskCompletionOverlay,
  useDoneTabCatchControls,
  useTaskCompletionFlights,
} from '../widgets/TaskCompletionEffect';
import { ConfirmDialog } from './ConfirmDialog';
import { WorkbenchCard } from './WorkbenchCard';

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

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  urgent: '紧急',
  high: '高',
  medium: '中',
  low: '低',
};

function getGreeting(hour: number): string {
  if (hour < 12) return '上午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function defaultEventHour(now: Date): string {
  const nextHour = Math.min(23, now.getHours() + 1);
  return `${String(nextHour).padStart(2, '0')}:00`;
}

function addOneHour(hhmm: string): string {
  const [hh, mm] = hhmm.split(':').map((n) => Number(n));
  const h = Number.isFinite(hh) ? hh : 9;
  const m = Number.isFinite(mm) ? mm : 0;
  const nextH = (h + 1) % 24;
  return `${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function TodayOverview() {
  const tasks = useWorkbenchStore((s) => s.tasks);
  const events = useWorkbenchStore((s) => s.events);
  const focusStats = useWorkbenchStore((s) => s.focusStats);
  const hiddenWidgets = useWorkbenchStore((s) => s.hiddenWidgets);
  const createTask = useWorkbenchStore((s) => s.createTask);
  const updateTask = useWorkbenchStore((s) => s.updateTask);
  const deleteTask = useWorkbenchStore((s) => s.deleteTask);
  const createEvent = useWorkbenchStore((s) => s.createEvent);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);

  const [now, setNow] = useState(() => new Date());
  const [taskTab, setTaskTab] = useState<'open' | 'done'>('open');
  const [showAddTask, setShowAddTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const taskInputRef = useRef<HTMLInputElement>(null);

  const [showAddEvent, setShowAddEvent] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventTime, setEventTime] = useState(() => defaultEventHour(new Date()));
  const [eventEndTime, setEventEndTime] = useState(() => addOneHour(defaultEventHour(new Date())));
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

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const todayKey = toDateKey(now);
  const showTasks = !hiddenWidgets.includes('tasks');
  const showCalendar = !hiddenWidgets.includes('calendar');

  const openTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'done')
        .sort((a, b) => {
          const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
          if (pDiff !== 0) return pDiff;
          return b.createdAt.localeCompare(a.createdAt);
        }),
    [tasks],
  );

  const doneTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === 'done')
        .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt)),
    [tasks],
  );

  const visibleTasks = taskTab === 'open' ? openTasks : doneTasks;

  const todayEvents = useMemo(
    () =>
      events
        .filter((ev) => toDateKey(new Date(ev.startAt)) === todayKey)
        .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    [events, todayKey],
  );

  const upcomingEvents = useMemo(() => {
    const endHorizon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 8);
    return events
      .filter((ev) => {
        const start = new Date(ev.startAt);
        const key = toDateKey(start);
        return key > todayKey && start < endHorizon;
      })
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .slice(0, 3);
  }, [events, now, todayKey]);

  const nextEvent = useMemo(
    () => todayEvents.find((ev) => new Date(ev.endAt) > now) ?? null,
    [now, todayEvents],
  );

  const dateHeading = `${now.getMonth() + 1}月${now.getDate()}日 · ${now.toLocaleDateString('zh-CN', {
    weekday: 'short',
  })}`;
  const greeting = getGreeting(now.getHours());

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = taskTitle.trim();
    if (!trimmed) return;
    setTaskTitle('');
    await createTask({ title: trimmed, priority: taskPriority });
    taskInputRef.current?.focus();
  };

  const handleAddEvent = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = eventTitle.trim();
    if (!trimmed) return;
    const [hh, mm] = eventTime.split(':').map((n) => Number(n));
    const [eh, em] = eventEndTime.split(':').map((n) => Number(n));
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      Number.isFinite(hh) ? hh : 9,
      Number.isFinite(mm) ? mm : 0,
      0,
    );
    let end = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      Number.isFinite(eh) ? eh : start.getHours() + 1,
      Number.isFinite(em) ? em : 0,
      0,
    );
    if (end.getTime() <= start.getTime()) {
      end = new Date(start.getTime() + 60 * 60 * 1000);
    }
    setEventTitle('');
    setShowAddEvent(false);
    await createEvent({
      title: trimmed,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
    });
  };

  return (
    <section className="space-y-4">
      {/* Editorial Date & Daily Summary Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
        <div className="hero-date-header">
          <h1 className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-[var(--text-primary)]">
            {dateHeading}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {greeting} · <span className="tabular-nums font-medium">{openTasks.length}</span> 项待办 · 今日{' '}
            <span className="tabular-nums font-medium">{todayEvents.length}</span> 场日程
            {nextEvent && (
              <span>
                {' '}
                · 下一场 <span className="tabular-nums">{formatTime(nextEvent.startAt)}</span>{' '}
                {nextEvent.title}
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveView('calendar')}
            className="liquid-pill glass-floating-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Clock className="h-3 w-3" />
            <span className="tabular-nums">今日专注 {focusStats.todayMinutes}m</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('tasks')}
            className="liquid-pill glass-floating-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <CheckSquare className="h-3 w-3" />
            <span className="tabular-nums">
              完成 {doneTasks.length}/{tasks.length}
            </span>
          </button>
        </div>
      </div>

      {/* Fixed Two-Column Overview */}
      {(showTasks || showCalendar) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {showTasks && (
            <WorkbenchCard
              className={`flex h-[320px] flex-col overflow-hidden ${
                showCalendar ? 'lg:col-span-7' : 'lg:col-span-12'
              }`}
            >
              <div className="flex shrink-0 items-center justify-between px-5 pb-2.5 pt-4">
                <div className="flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-[var(--text-secondary)]" />
                  <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                    今日待办
                  </h2>
                  <span className="tabular-nums rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                    {openTasks.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="liquid-segmented flex items-center text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTaskTab('open')}
                      className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                        taskTab === 'open'
                          ? 'liquid-pill text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      待办
                    </button>
                    <motion.button
                      ref={doneTabRef}
                      type="button"
                      animate={doneTabControls}
                      onClick={() => setTaskTab('done')}
                      className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                        taskTab === 'done'
                          ? 'liquid-pill text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      已完成
                    </motion.button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddTask((v) => !v)}
                    title="新建待办"
                    className={`rounded-full p-1.5 transition ${
                      showAddTask ? 'liquid-pill-active' : 'liquid-pill text-[var(--text-secondary)]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveView('tasks')}
                    className="inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    全部
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {showAddTask && (
                <form onSubmit={handleAddTask} className="flex shrink-0 gap-1.5 px-5 pb-2.5">
                  <input
                    ref={taskInputRef}
                    autoFocus
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setShowAddTask(false);
                      }
                    }}
                    placeholder="输入待办标题，回车添加..."
                    className="liquid-input min-w-0 flex-1 rounded-xl px-3 py-1.5 text-xs"
                  />
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                    className="liquid-input rounded-xl px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                  >
                    <option value="low">低</option>
                    <option value="medium">中</option>
                    <option value="high">高</option>
                    <option value="urgent">紧急</option>
                  </select>
                  <button
                    type="submit"
                    className="liquid-btn-primary rounded-xl px-3 text-xs font-medium"
                  >
                    添加
                  </button>
                </form>
              )}

              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-5 pb-4">
                {visibleTasks.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>
                      {taskTab === 'open' ? '今日待办已全部清空' : '暂无已完成待办'}
                    </span>
                    {taskTab === 'open' && !showAddTask && (
                      <button
                        type="button"
                        onClick={() => setShowAddTask(true)}
                        className="liquid-pill rounded-full px-3 py-1 text-[11px] text-[var(--text-primary)]"
                      >
                        + 添加一条待办
                      </button>
                    )}
                  </div>
                ) : (
                  visibleTasks.map((task) => {
                    const isDone = task.status === 'done';
                    const isCompleting = completingIds.has(task.id);
                    return (
                      <div
                        key={task.id}
                        data-task-row
                        className={`group/item liquid-subcard flex items-center gap-1.5 px-3 py-1.5 text-xs transition-opacity ${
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

                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${PRIORITY_DOT[task.priority]}`}
                          />

                          <span
                            className={`min-w-0 flex-1 truncate ${
                              isDone
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {task.title}
                          </span>

                          {task.dueDate && (
                            <span className="tabular-nums shrink-0 text-[10px] text-[var(--text-muted)]">
                              {formatShortDate(task.dueDate)}
                            </span>
                          )}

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
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] group-hover/item:opacity-100 focus-visible:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </WorkbenchCard>
          )}

          {showCalendar && (
            <WorkbenchCard
              className={`flex h-[320px] flex-col overflow-hidden ${
                showTasks ? 'lg:col-span-5' : 'lg:col-span-12'
              }`}
            >
              <div className="flex shrink-0 items-center justify-between px-5 pb-2.5 pt-4">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="h-4 w-4 text-[var(--text-secondary)]" />
                  <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                    今日日程
                  </h2>
                  <span className="tabular-nums rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                    {todayEvents.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextStart = defaultEventHour(new Date());
                      setEventTime(nextStart);
                      setEventEndTime(addOneHour(nextStart));
                      setShowAddEvent((v) => !v);
                    }}
                    title="添加今日日程"
                    className={`rounded-full p-1.5 transition ${
                      showAddEvent ? 'liquid-pill-active' : 'liquid-pill text-[var(--text-secondary)]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('calendar')}
                    className="inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    日历
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {showAddEvent && (
                <form onSubmit={handleAddEvent} className="flex shrink-0 flex-wrap items-center gap-1.5 px-5 pb-2.5">
                  <input
                    autoFocus
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setShowAddEvent(false);
                      }
                    }}
                    placeholder="添加今日日程..."
                    className="liquid-input min-w-0 flex-1 rounded-xl px-3 py-1.5 text-xs"
                  />
                  <input
                    type="time"
                    value={eventTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEventTime(val);
                      if (val >= eventEndTime) {
                        setEventEndTime(addOneHour(val));
                      }
                    }}
                    aria-label="开始时间"
                    className="liquid-input rounded-xl px-2 py-1 text-[11px] text-[var(--text-secondary)]"
                  />
                  <span className="text-[10px] text-[var(--text-muted)]">-</span>
                  <input
                    type="time"
                    value={eventEndTime}
                    onChange={(e) => setEventEndTime(e.target.value)}
                    aria-label="结束时间"
                    className="liquid-input rounded-xl px-2 py-1 text-[11px] text-[var(--text-secondary)]"
                  />
                  <button
                    type="submit"
                    className="liquid-btn-primary whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-medium"
                  >
                    添加
                  </button>
                </form>
              )}

              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
                {todayEvents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-[var(--text-muted)]">
                    <span>今天暂无安排，享受专注节奏</span>
                    {!showAddEvent && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextStart = defaultEventHour(new Date());
                          setEventTime(nextStart);
                          setEventEndTime(addOneHour(nextStart));
                          setShowAddEvent(true);
                        }}
                        className="liquid-pill rounded-full px-3 py-1 text-[11px] text-[var(--text-primary)]"
                      >
                        + 添加今日日程
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {todayEvents.map((ev) => {
                      const start = new Date(ev.startAt);
                      const end = new Date(ev.endAt);
                      const isNow = start <= now && now < end;
                      const minsUntil = Math.round((start.getTime() - now.getTime()) / 60_000);
                      const isSoon = !isNow && minsUntil > 0 && minsUntil <= 60;
                      const isPast = end <= now;

                      return (
                        <div
                          key={ev.id}
                          onClick={() => setActiveView('calendar')}
                          className={`liquid-subcard flex cursor-pointer items-start gap-3 px-3 py-2.5 text-xs ${
                            isPast ? 'opacity-55' : ''
                          }`}
                        >
                          <div className="tabular-nums w-11 shrink-0 pt-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                            {ev.allDay ? '全天' : formatTime(ev.startAt)}
                          </div>

                          <div className="flex flex-col items-center pt-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: ev.color }}
                            />
                            <span className="mt-1 h-4 w-px bg-[var(--divider)]" />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-medium text-[var(--text-primary)]">
                                {ev.title}
                              </span>
                              {isNow && (
                                <span className="shrink-0 rounded-full bg-[var(--status-success-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-success)]">
                                  进行中
                                </span>
                              )}
                              {isSoon && (
                                <span className="shrink-0 rounded-full bg-[var(--status-warning-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-warning)]">
                                  即将开始
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                              {!ev.allDay && (
                                <span className="tabular-nums">
                                  {formatTime(ev.startAt)} - {formatTime(ev.endAt)}
                                </span>
                              )}
                              {ev.location && (
                                <span className="inline-flex items-center gap-0.5 truncate">
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  {ev.location}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {todayEvents.length < 3 && upcomingEvents.length > 0 && (
                  <div className="mt-3 border-t border-[var(--divider)] pt-2.5">
                    <div className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      接下来
                    </div>
                    <div className="space-y-1.5">
                      {upcomingEvents.map((ev) => (
                        <div
                          key={ev.id}
                          onClick={() => setActiveView('calendar')}
                          className="liquid-subcard flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-xs"
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: ev.color }}
                          />
                          <span className="tabular-nums shrink-0 text-[11px] text-[var(--text-muted)]">
                            {formatShortDate(ev.startAt)}{' '}
                            {ev.allDay ? '全天' : formatTime(ev.startAt)}
                          </span>
                          <span className="truncate text-[var(--text-primary)]">{ev.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </WorkbenchCard>
          )}
        </div>
      )}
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
    </section>
  );
}
