import type { FocusMode, WidgetSizeKey } from '@bentodesk/shared';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useMemo } from 'react';
import { GlassTabs } from '@/components/liquid-glass';
import { POMODORO_LABELS, POMODORO_MINUTES, usePomodoroStore } from '../../stores/pomodoroStore';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { BentoCard } from './BentoCard';

interface PomodoroWidgetProps {
  size?: WidgetSizeKey;
}

export function PomodoroWidget({ size = 'S' }: PomodoroWidgetProps) {
  const tasks = useWorkbenchStore((s) => s.tasks);
  const focusStats = useWorkbenchStore((s) => s.focusStats);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);

  const {
    mode,
    secondsLeft,
    running,
    selectedTaskId,
    switchMode,
    setSelectedTaskId,
    toggleRun,
    reset,
  } = usePomodoroStore();

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== 'done'), [tasks]);

  const totalSeconds = POMODORO_MINUTES[mode] * 60;
  const progress = Math.max(0, Math.min(1, 1 - secondsLeft / totalSeconds));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const ringColor = mode === 'focus' ? 'var(--track-fill)' : '#10b981';

  return (
    <BentoCard
      widgetId="pomodoro"
      title="专注番茄钟"
      icon={<Timer className="h-3.5 w-3.5" />}
      onExpand={() => setActiveView('calendar')}
      badge={
        <span className="tabular-nums shrink-0 whitespace-nowrap rounded-full bg-[var(--status-success-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-success)]">
          今日 {focusStats.todayMinutes}m
        </span>
      }
    >
      <div className="flex h-full flex-col justify-between gap-2">
        <GlassTabs
          aria-label="专注模式"
          size="sm"
          value={mode}
          onValueChange={switchMode}
          highlightClassName="bg-white shadow-xs dark:bg-neutral-700"
          className="grid w-full grid-cols-3 [&>button]:w-full"
          options={(['focus', 'short_break', 'long_break'] as FocusMode[]).map((m) => ({
            value: m,
            label: POMODORO_LABELS[m],
          }))}
        />

        <div className="flex items-center justify-between gap-3 px-0.5">
          <div
            className={`relative flex shrink-0 items-center justify-center rounded-full bg-[var(--bg-elevated)] ${
              size === 'M' ? 'h-24 w-24' : 'h-19 w-19'
            }`}
          >
            <svg
              className={`-rotate-90 ${size === 'M' ? 'h-24 w-24' : 'h-19 w-19'}`}
              viewBox="0 0 80 80"
            >
              <circle
                cx="40"
                cy="40"
                r="33"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="5"
              />
              <circle
                cx="40"
                cy="40"
                r="33"
                fill="none"
                stroke={ringColor}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 33}
                strokeDashoffset={2 * Math.PI * 33 * (1 - progress)}
              />
            </svg>
            <span className="tabular-nums absolute text-sm font-semibold tracking-tight">
              {mm}:{ss}
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="liquid-input w-full rounded-xl px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]"
            >
              <option value="">关联待办（可选）</option>
              {openTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleRun}
                className="liquid-btn-primary flex flex-1 items-center justify-center gap-1 rounded-full py-1.5 text-xs font-medium"
              >
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {running ? '暂停' : '开始'}
              </button>
              <button
                type="button"
                onClick={reset}
                className="liquid-pill rounded-full p-1.5 text-[var(--text-secondary)]"
                title="重置"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1 text-[10px] text-[var(--text-muted)]">
          <span className="tabular-nums">今日完成 {focusStats.todayCount} 个番茄</span>
          <span className="tabular-nums">本周累计 {focusStats.weekMinutes} 分钟</span>
        </div>
      </div>
    </BentoCard>
  );
}
