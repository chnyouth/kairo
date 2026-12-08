import type { CalendarEvent } from '@bentodesk/shared';
import { ChevronLeft, ChevronRight, Clock, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { formatRelativeDateTime, formatTime, getMonthGrid, toDateKey } from '../../lib/date';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { ConfirmDialog } from '../layout/ConfirmDialog';

const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#ff375f', '#64d2ff'];

export function CalendarView() {
  const events = useWorkbenchStore((s) => s.events);
  const focusSessions = useWorkbenchStore((s) => s.focusSessions);
  const focusStats = useWorkbenchStore((s) => s.focusStats);
  const createEvent = useWorkbenchStore((s) => s.createEvent);
  const deleteEvent = useWorkbenchStore((s) => s.deleteEvent);

  const [cursor, setCursor] = useState(() => new Date());
  const [selectedKey, setSelectedKey] = useState(() => toDateKey(new Date()));
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [color, setColor] = useState(COLORS[0]);
  const [location, setLocation] = useState('');
  const [timeError, setTimeError] = useState<string | null>(null);
  const [pendingDeleteEvent, setPendingDeleteEvent] = useState<CalendarEvent | null>(null);

  const todayKey = toDateKey(new Date());
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const grid = useMemo(() => getMonthGrid(year, month), [year, month]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, typeof events>();
    for (const ev of events) {
      const key = toDateKey(new Date(ev.startAt));
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const selectedEvents = eventsByDate.get(selectedKey) ?? [];

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const startDate = new Date(`${selectedKey}T${startTime}:00`);
    const endDate = new Date(`${selectedKey}T${endTime}:00`);
    if (endDate.getTime() <= startDate.getTime()) {
      setTimeError('结束时间需晚于开始时间');
      return;
    }
    setTimeError(null);
    setTitle('');
    await createEvent({
      title: trimmed,
      startAt: startDate.toISOString(),
      endAt: endDate.toISOString(),
      color,
      location: location.trim(),
    });
    setLocation('');
  };

  return (
    <div className="flex h-full gap-4 p-4">
      {/* Month calendar */}
      <div className="liquid-glass flex min-w-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            {year} 年 {month + 1} 月
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursor(now);
                setSelectedKey(toDateKey(now));
              }}
              className="liquid-pill rounded-full px-3 py-1 text-xs"
            >
              今天
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              className="liquid-pill rounded-full p-1.5"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              className="liquid-pill rounded-full p-1.5"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mb-1 grid grid-cols-7 gap-1.5 text-center text-[11px] text-[var(--text-muted)]">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        <div className="grid flex-1 grid-cols-7 grid-rows-6 gap-1.5">
          {grid.map((date) => {
            const key = toDateKey(date);
            const inMonth = date.getMonth() === month;
            const isSelected = key === selectedKey;
            const isToday = key === todayKey;
            const dayList = eventsByDate.get(key) ?? [];

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedKey(key)}
                className={`liquid-subcard flex flex-col items-start p-1.5 text-left ${
                  isSelected
                    ? 'liquid-subcard-active ring-inset ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]'
                    : ''
                } ${inMonth ? '' : 'opacity-45'}`}
              >
                <span
                  className={`tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-medium ${
                    isToday ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : ''
                  }`}
                >
                  {date.getDate()}
                </span>
                <div className="mt-1 w-full space-y-0.5 overflow-hidden">
                  {dayList.slice(0, 2).map((ev) => (
                    <div
                      key={ev.id}
                      className="truncate rounded-md px-1.5 py-0.5 text-[10px] text-white"
                      style={{ backgroundColor: ev.color }}
                    >
                      {ev.title}
                    </div>
                  ))}
                  {dayList.length > 2 && (
                    <div className="text-[10px] text-[var(--text-muted)]">
                      +{dayList.length - 2} 更多
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Side details & focus history */}
      <div className="flex w-88 shrink-0 flex-col gap-4">
        <div className="liquid-glass p-4">
          <h3 className="mb-2.5 text-xs font-semibold">{selectedKey} 日程</h3>
          <form onSubmit={handleAdd} className="space-y-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="日程标题..."
              className="liquid-input w-full rounded-xl px-2.5 py-1.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input
                type="time"
                value={startTime}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartTime(val);
                  setTimeError(null);
                }}
                aria-label="开始时间"
                className="liquid-input rounded-xl px-2 py-1"
              />
              <input
                type="time"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setTimeError(null);
                }}
                aria-label="结束时间"
                className="liquid-input rounded-xl px-2 py-1"
              />
            </div>
            {timeError && (
              <div className="text-[11px] text-[var(--status-danger)]">{timeError}</div>
            )}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 py-1 pl-1">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`选择颜色 ${c}`}
                    onClick={() => setColor(c)}
                    className={`h-4 w-4 rounded-full transition ${
                      color === c
                        ? 'scale-110 ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="liquid-btn-primary inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                添加
              </button>
            </div>
          </form>

          <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
            {selectedEvents.length === 0 ? (
              <div className="py-4 text-center text-xs text-[var(--text-muted)]">暂无安排</div>
            ) : (
              selectedEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="liquid-subcard flex items-center justify-between px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: ev.color }}
                      />
                      <span className="truncate">{ev.title}</span>
                    </div>
                    <div className="tabular-nums mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {formatTime(ev.startAt)} - {formatTime(ev.endAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteEvent(ev)}
                    aria-label="删除日程"
                    title="删除日程"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="liquid-glass flex min-h-0 flex-1 flex-col p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold">
              <Clock className="h-3.5 w-3.5 text-[var(--status-success)]" />
              专注统计
            </h3>
            <span className="tabular-nums text-[11px] font-medium text-[var(--status-success)]">
              本周 {focusStats.weekMinutes} 分钟 ({focusStats.weekCount} 次)
            </span>
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
            {focusSessions.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                暂无专注记录，在首页番茄钟开始一段专注吧
              </div>
            ) : (
              focusSessions.slice(0, 20).map((s) => (
                <div
                  key={s.id}
                  className="liquid-subcard flex items-center justify-between px-2.5 py-2 text-xs"
                >
                  <span className="font-medium">
                    {s.mode === 'focus' ? '番茄专注' : s.mode === 'short_break' ? '短休息' : '长休息'}
                  </span>
                  <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                    {s.durationMinutes}m · {formatRelativeDateTime(s.endedAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={pendingDeleteEvent !== null}
        title="确认删除日程？"
        description={pendingDeleteEvent ? `「${pendingDeleteEvent.title}」删除后无法恢复。` : ''}
        confirmLabel="确认删除"
        destructive
        onCancel={() => setPendingDeleteEvent(null)}
        onConfirm={() => {
          if (pendingDeleteEvent) {
            void deleteEvent(pendingDeleteEvent.id);
            setPendingDeleteEvent(null);
          }
        }}
      />
    </div>
  );
}
