import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { formatTime, getMonthGrid, toDateKey } from '../../lib/date';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { BentoCard } from './BentoCard';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export function CalendarWidget() {
  const events = useWorkbenchStore((s) => s.events);
  const createEvent = useWorkbenchStore((s) => s.createEvent);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);

  const [cursor, setCursor] = useState(() => new Date());
  const [selectedKey, setSelectedKey] = useState(() => toDateKey(new Date()));
  const [showAdd, setShowAdd] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const grid = useMemo(() => getMonthGrid(year, month), [year, month]);

  const eventDateKeys = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      set.add(toDateKey(new Date(ev.startAt)));
    }
    return set;
  }, [events]);

  const dayEvents = useMemo(
    () => events.filter((ev) => toDateKey(new Date(ev.startAt)) === selectedKey),
    [events, selectedKey],
  );

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    setQuickTitle('');
    setShowAdd(false);
    const start = new Date(`${selectedKey}T09:00:00`);
    const end = new Date(`${selectedKey}T10:00:00`);
    await createEvent({
      title,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
    });
  };

  const todayDate = new Date();
  const weekdayLabel = todayDate.toLocaleDateString('zh-CN', { weekday: 'long' });

  return (
    <BentoCard
      widgetId="calendar"
      title="日程安排"
      icon={<CalendarIcon className="h-3.5 w-3.5" />}
      onExpand={() => setActiveView('calendar')}
      actions={
        <div className="flex items-center gap-1">
          <div className="liquid-segmented flex items-center gap-0.5 px-1 text-[10px] text-[var(--text-secondary)]">
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              className="rounded-full p-0.5 hover:bg-[var(--bg-hover)]"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <span className="tabular-nums px-1 font-medium">
              {year}/{String(month + 1).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              className="rounded-full p-0.5 hover:bg-[var(--bg-hover)]"
            >
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            title="快速添加日程"
            className={`rounded-full p-1 transition ${
              showAdd ? 'liquid-pill-active' : 'liquid-pill text-[var(--text-secondary)]'
            }`}
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      }
    >
      {/* Apple Calendar editorial hero date */}
      <div className="mb-2 flex items-baseline justify-between px-0.5">
        <div className="flex items-baseline gap-2">
          <span className="tabular-nums text-2xl font-bold tracking-tight">
            {todayDate.getDate()}
          </span>
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {todayDate.getMonth() + 1}月 · {weekdayLabel}
          </span>
        </div>
        <span className="text-[11px] text-[var(--text-muted)]">
          选中 {selectedKey.slice(5)}
        </span>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] text-[var(--text-muted)]">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-0.5 font-medium">
            {w}
          </div>
        ))}
        {grid.map((date) => {
          const key = toDateKey(date);
          const isCurrentMonth = date.getMonth() === month;
          const isSelected = key === selectedKey;
          const isToday = key === toDateKey(new Date());
          const hasEvents = eventDateKeys.has(key);

          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedKey(key)}
              className={`relative flex h-6 flex-col items-center justify-center rounded-lg text-[11px] tabular-nums transition ${
                isSelected
                  ? 'liquid-pill-active font-semibold'
                  : isToday
                    ? 'border border-[var(--accent)] text-[var(--accent)]'
                    : isCurrentMonth
                      ? 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      : 'text-[var(--text-muted)] opacity-45 hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span>{date.getDate()}</span>
              {hasEvents && (
                <span
                  className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                    isSelected ? 'bg-white' : 'bg-[var(--accent)]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {showAdd && (
        <form onSubmit={handleQuickAdd} className="mt-2 flex gap-1.5">
          <input
            autoFocus
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={`在 ${selectedKey.slice(5)} 添加日程...`}
            className="liquid-input min-w-0 flex-1 rounded-xl px-2.5 py-1 text-[11px]"
          />
          <button
            type="submit"
            className="liquid-btn-primary rounded-xl px-2.5 text-[11px] font-medium"
          >
            添加
          </button>
        </form>
      )}

      <div className="mt-2 space-y-1.5">
        {dayEvents.length === 0 ? (
          <div className="py-1.5 text-center text-[11px] text-[var(--text-muted)]">
            {selectedKey} 暂无日程
          </div>
        ) : (
          dayEvents.map((ev) => (
            <div
              key={ev.id}
              className="liquid-subcard flex items-center gap-2 px-2.5 py-1.5 text-xs"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: ev.color }}
              />
              <span className="tabular-nums shrink-0 text-[11px] text-[var(--text-muted)]">
                {ev.allDay ? '全天' : formatTime(ev.startAt)}
              </span>
              <span className="truncate text-[var(--text-primary)]">{ev.title}</span>
            </div>
          ))
        )}
      </div>
    </BentoCard>
  );
}
