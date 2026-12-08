import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ChevronDown,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Search,
  SkipForward,
  Sun,
  Timer,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass';
import type { ClientPlatform } from '../../lib/platform';
import { AMBIENT_PRESETS, useMediaStore } from '../../stores/mediaStore';
import { POMODORO_LABELS, usePomodoroStore } from '../../stores/pomodoroStore';
import { useWorkbenchStore } from '../../stores/workbenchStore';

interface DynamicIslandProps {
  platform: ClientPlatform;
}

export function DynamicIsland({ platform }: DynamicIslandProps) {
  const [expanded, setExpanded] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
  );
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const theme = useWorkbenchStore((s) => s.theme);
  const setTheme = useWorkbenchStore((s) => s.setTheme);
  const loadAll = useWorkbenchStore((s) => s.loadAll);
  const loading = useWorkbenchStore((s) => s.loading);
  const setCommandPaletteOpen = useWorkbenchStore((s) => s.setCommandPaletteOpen);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);

  const pomoMode = usePomodoroStore((s) => s.mode);
  const pomoSeconds = usePomodoroStore((s) => s.secondsLeft);
  const pomoRunning = usePomodoroStore((s) => s.running);
  const togglePomo = usePomodoroStore((s) => s.toggleRun);

  const mediaMode = useMediaStore((s) => s.sourceMode);
  const mediaPlaying = useMediaStore((s) => s.playing);
  const activeAmbientId = useMediaStore((s) => s.activeAmbientId);
  const tracks = useMediaStore((s) => s.tracks);
  const activeTrackId = useMediaStore((s) => s.activeTrackId);
  const systemMedia = useMediaStore((s) => s.systemMedia);
  const toggleMedia = useMediaStore((s) => s.togglePlay);
  const nextTrack = useMediaStore((s) => s.nextTrack);

  useEffect(() => {
    const timer = setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      );
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const mm = String(Math.floor(pomoSeconds / 60)).padStart(2, '0');
  const ss = String(pomoSeconds % 60).padStart(2, '0');

  const activePreset =
    AMBIENT_PRESETS.find((p) => p.id === activeAmbientId) ?? AMBIENT_PRESETS[0];
  const activeTrack = tracks.find((t) => t.id === activeTrackId) ?? null;
  const mediaTitle =
    mediaMode === 'system' && systemMedia?.available
      ? systemMedia.title || systemMedia.appName
      : mediaMode === 'local' && activeTrack
        ? activeTrack.title
        : activePreset.title;

  return (
    <>
      {expanded && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => setExpanded(false)}
          aria-hidden="true"
        />
      )}

      <div className="app-no-drag fixed left-1/2 top-2.5 z-30 flex -translate-x-1/2 flex-col items-center">
        <GlassButtonGroup
          size="sm"
          material="tinted"
          aria-label="灵动岛"
          className="bg-white/85 text-neutral-900 shadow-[var(--chrome-shadow)] dark:bg-neutral-900/82 dark:text-white"
        >
          <GlassButtonGroupItem
            aria-label={expanded ? '收起灵动岛面板' : '展开灵动岛面板'}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="gap-1.5"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                pomoRunning
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : 'bg-[var(--accent)]'
              }`}
            />
            <span className="tabular-nums font-semibold tracking-tight">{clockText}</span>

            {pomoRunning && (
              <>
                <span className="opacity-30">|</span>
                <span className="tabular-nums flex items-center gap-1 text-[var(--status-success)]">
                  <Timer className="h-3 w-3" />
                  {mm}:{ss}
                </span>
              </>
            )}

            {mediaPlaying && (
              <>
                <span className="opacity-30">|</span>
                <span className="flex items-center gap-1.5">
                  <span className="flex items-end gap-0.5">
                    <span className="eq-bar w-0.5 rounded-full bg-[var(--accent)]" />
                    <span className="eq-bar w-0.5 rounded-full bg-[var(--accent)]" style={{ animationDelay: '180ms' }} />
                  </span>
                  <span className="max-w-28 truncate text-[11px]">{mediaTitle}</span>
                </span>
              </>
            )}

            <ChevronDown
              className={`h-3 w-3 opacity-60 transition-transform ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </GlassButtonGroupItem>

          <GlassButtonGroupSeparator />

          <GlassButtonGroupItem
            aria-label="打开全局命令面板"
            onClick={() => {
              setExpanded(false);
              setCommandPaletteOpen(true);
            }}
            className="gap-1.5 text-[11px]"
          >
            <Search />
            <kbd className="text-[10px] opacity-70">{platform.modKey}K</kbd>
          </GlassButtonGroupItem>
        </GlassButtonGroup>

        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: -6 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={
                reduceMotion
                  ? { opacity: 0, transition: { duration: 0.11 } }
                  : {
                      opacity: 0,
                      scale: 0.96,
                      y: -4,
                      transition: { duration: 0.13, ease: [0.23, 1, 0.32, 1] },
                    }
              }
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              style={{ transformOrigin: 'top center' }}
              className="liquid-modal mt-2.5 w-[380px] max-w-[92vw] p-3.5 text-xs"
            >
            <div className="grid grid-cols-2 gap-2.5">
              {/* Live Pomodoro card */}
              <div className="liquid-subcard flex flex-col justify-between p-3">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{POMODORO_LABELS[pomoMode]}计时</span>
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      setActiveView('calendar');
                    }}
                    className="hover:text-[var(--text-primary)]"
                  >
                    统计 →
                  </button>
                </div>
                <div className="my-1.5 flex items-center justify-between">
                  <span className="tabular-nums text-lg font-bold tracking-tight">
                    {mm}:{ss}
                  </span>
                  <button
                    type="button"
                    onClick={togglePomo}
                    className="liquid-btn-primary flex h-7 w-7 items-center justify-center rounded-full"
                  >
                    {pomoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                  </button>
                </div>
              </div>

              {/* Live Music / Ambient card */}
              <div className="liquid-subcard flex flex-col justify-between p-3">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {mediaMode === 'system'
                    ? systemMedia?.appName || '系统音乐'
                    : mediaMode === 'local'
                      ? '本地音乐'
                      : '专注声景'}
                </div>
                <div className="my-1.5 flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold">{mediaTitle}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={toggleMedia}
                      className="liquid-btn-primary flex h-7 w-7 items-center justify-center rounded-full"
                    >
                      {mediaPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={nextTrack}
                      className="liquid-pill flex h-7 w-7 items-center justify-center rounded-full"
                    >
                      <SkipForward className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => void loadAll()}
                className="liquid-pill flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-[11px] font-medium text-[var(--text-primary)]"
              >
                <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                同步工作台
              </button>
              <button
                type="button"
                onClick={() => void setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="liquid-pill flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-[11px] font-medium text-[var(--text-primary)]"
              >
                {theme === 'dark' ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                {theme === 'dark' ? '浅色简约' : '深色简约'}
              </button>
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
