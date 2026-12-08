import {
  Check,
  Copy,
  FolderOpen,
  ListMusic,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { type ChangeEvent, memo, useEffect, useRef, useState } from 'react';
import { AMBIENT_PRESETS, useMediaStore } from '../../stores/mediaStore';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import {
  DEFAULT_MUSIC_AVATAR,
  ExpandedMusicCard,
  resolveMusicCoverArt,
} from './ExpandedMusicCard';

type PlayerViewMode = 'pill' | 'compact' | 'expanded';

const CoverArtwork = memo(function CoverArtwork({
  sizeClass,
  artworkUrl,
  holdPreviousOnNull = false,
}: {
  sizeClass: string;
  artworkUrl?: string | null;
  holdPreviousOnNull?: boolean;
}) {
  const [displayedUrl, setDisplayedUrl] = useState<string | null>(artworkUrl ?? null);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }

    if (!artworkUrl) {
      if (holdPreviousOnNull && displayedUrl) {
        clearTimerRef.current = setTimeout(() => {
          clearTimerRef.current = null;
          setDisplayedUrl(null);
        }, 1200);
        return () => {
          if (clearTimerRef.current) {
            clearTimeout(clearTimerRef.current);
            clearTimerRef.current = null;
          }
        };
      }
      setDisplayedUrl(null);
      return;
    }

    if (artworkUrl === displayedUrl) return;

    let cancelled = false;
    const loader = new Image();
    loader.onload = () => {
      if (cancelled) return;
      if (typeof loader.decode === 'function') {
        void loader
          .decode()
          .catch(() => {})
          .finally(() => {
            if (!cancelled) setDisplayedUrl(artworkUrl);
          });
      } else {
        setDisplayedUrl(artworkUrl);
      }
    };
    loader.onerror = () => {
      if (!cancelled && !holdPreviousOnNull) {
        setDisplayedUrl(null);
      }
    };
    loader.src = artworkUrl;

    return () => {
      cancelled = true;
    };
  }, [artworkUrl, displayedUrl, holdPreviousOnNull]);

  return (
    <div
      className={`${sizeClass} relative shrink-0 overflow-hidden shadow-sm`}
      style={{
        background:
          'radial-gradient(circle at 38% 58%, #ff6b4a 0%, #ff8ea3 28%, transparent 56%), radial-gradient(circle at 68% 42%, #38bdf8 0%, #2dd4bf 36%, transparent 64%), linear-gradient(155deg, #3b82f6 0%, #60a5fa 45%, #34d399 100%)',
      }}
    >
      <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
        <defs>
          <radialGradient id="floating-peak-grad" cx="42%" cy="55%" r="55%">
            <stop offset="0%" stopColor="#ff5e3a" />
            <stop offset="45%" stopColor="#ff9bb3" />
            <stop offset="80%" stopColor="#7dd3fc" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M-5 80 C12 42, 26 16, 40 28 C54 40, 62 54, 85 80 Z"
          fill="url(#floating-peak-grad)"
        />
        <path
          d="M28 80 C44 50, 56 38, 84 62 L84 80 Z"
          fill="rgba(16, 185, 129, 0.52)"
        />
      </svg>

      {displayedUrl && (
        <img
          src={displayedUrl}
          alt="专辑封面"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-200"
        />
      )}
    </div>
  );
});

export function FloatingMusicPlayer() {
  const hiddenWidgets = useWorkbenchStore((s) => s.hiddenWidgets);
  const activeView = useWorkbenchStore((s) => s.activeView);
  const aiDrawerOpen = useWorkbenchStore((s) => s.aiDrawerOpen);
  const {
    sourceMode,
    playing,
    activeAmbientId,
    tracks,
    activeTrackId,
    likedIds,
    volume,
    currentTime,
    duration,
    systemTakeoverEnabled,
    systemMedia,
    setSystemTakeoverEnabled,
    selectSystemMode,
    selectAmbient,
    addLocalFiles,
    selectTrack,
    removeTrack,
    togglePlay,
    toggleLike,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
  } = useMediaStore();

  const [isWideDesktop, setIsWideDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true,
  );
  const preferredDesktopModeRef = useRef<PlayerViewMode>('compact');
  const [viewMode, setViewMode] = useState<PlayerViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1280 ? 'pill' : 'compact',
  );
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = () => setIsWideDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Keep player compact/expanded only on wide Dashboard; auto-collapse to sleek pill in full views
  // or narrow viewports so Dock & primary view action buttons are never occluded.
  useEffect(() => {
    setLibraryOpen(false);
    if (activeView === 'dashboard' && isWideDesktop) {
      setViewMode(preferredDesktopModeRef.current);
    } else {
      setViewMode('pill');
    }
  }, [activeView, isWideDesktop]);

  const updateViewMode = (next: PlayerViewMode) => {
    if (activeView === 'dashboard' && isWideDesktop) {
      preferredDesktopModeRef.current = next;
    }
    setViewMode(next);
  };

  useEffect(() => {
    if (!libraryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setLibraryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [libraryOpen]);

  if (hiddenWidgets.includes('music') || aiDrawerOpen) return null;

  const activePreset =
    AMBIENT_PRESETS.find((p) => p.id === activeAmbientId) ?? AMBIENT_PRESETS[0];
  const activeTrack = tracks.find((t) => t.id === activeTrackId) ?? null;

  const isSystemActive = sourceMode === 'system' && Boolean(systemMedia?.available);

  const currentItemId = isSystemActive
    ? `system:${systemMedia!.source}:${systemMedia!.title}:${systemMedia!.artist}`
    : sourceMode === 'local' && activeTrack
      ? activeTrack.id
      : `ambient:${activePreset.id}`;
  const isLiked = likedIds.includes(currentItemId);

  const displayTitle = isSystemActive
    ? systemMedia!.title || systemMedia!.appName
    : sourceMode === 'system'
      ? '等待本机播放'
      : sourceMode === 'local' && activeTrack
        ? activeTrack.title
        : activePreset.title;

  const displaySubtitle = isSystemActive
    ? [systemMedia!.artist || systemMedia!.album, systemMedia!.appName]
        .filter(Boolean)
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .join(' · ')
    : sourceMode === 'system'
      ? 'Apple Music · Spotify · 网易云 · QQ音乐'
      : sourceMode === 'local' && activeTrack
        ? activeTrack.artist
        : activePreset.subtitle.split(' · ')[0];

  const artworkUrl = resolveMusicCoverArt({
    sourceMode,
    activeAmbientId,
    activeTrackIndex: activeTrack ? tracks.findIndex((t) => t.id === activeTrack.id) : 0,
    systemArtworkUrl: isSystemActive ? systemMedia?.artworkDataUrl : null,
    systemSeed: isSystemActive
      ? `${systemMedia?.title ?? ''}-${systemMedia?.artist ?? ''}`
      : undefined,
  });

  const expandedArtist = isSystemActive
    ? systemMedia!.artist || systemMedia!.appName
    : sourceMode === 'local' && activeTrack
      ? activeTrack.artist
      : activePreset.subtitle.split(' · ')[0];
  const expandedHandle = isSystemActive
    ? `@${systemMedia!.appName}`
    : sourceMode === 'local'
      ? '本地曲库'
      : (activePreset.subtitle.split(' · ')[1] ?? '专注声景');
  const expandedSourceBadge = isSystemActive
    ? `系统接管 · ${systemMedia!.appName}`
    : sourceMode === 'local'
      ? '本地音频 · HTML Audio'
      : '内置专注声景 · Web Audio';
  const expandedAvatar =
    isSystemActive && systemMedia?.artworkDataUrl ? systemMedia.artworkDataUrl : DEFAULT_MUSIC_AVATAR;

  const hasDuration = duration > 0;
  const canSeek =
    sourceMode === 'ambient' ||
    (sourceMode === 'local' && hasDuration) ||
    (isSystemActive && Boolean(systemMedia?.canSeek) && hasDuration);
  const canControl = !isSystemActive || Boolean(systemMedia?.canControl);

  const safeDuration = hasDuration ? duration : 100;
  const clampedTime = hasDuration ? Math.min(currentTime, safeDuration) : 0;
  const pct = hasDuration ? Math.max(0, Math.min(100, (clampedTime / safeDuration) * 100)) : 0;

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addLocalFiles(e.target.files);
      setLibraryOpen(false);
    }
    e.target.value = '';
  };

  const handleCopyCommand = () => {
    void navigator.clipboard?.writeText('brew install media-control').then(() => {
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    });
  };

  const progressBar = (
    <input
      type="range"
      min={0}
      max={safeDuration}
      step={1}
      value={clampedTime}
      disabled={!canSeek}
      onChange={(e) => seek(Number(e.target.value))}
      aria-label="播放进度"
      className={`minimal-range w-full ${!hasDuration ? 'opacity-45' : ''} ${
        !canSeek ? 'cursor-default' : ''
      }`}
      style={{
        background: `linear-gradient(to right, var(--track-fill) 0%, var(--track-fill) ${pct}%, var(--track-bg) ${pct}%, var(--track-bg) 100%)`,
      }}
    />
  );

  return (
    <>
      {libraryOpen && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => setLibraryOpen(false)}
          aria-hidden="true"
        />
      )}

      <div
        className={`app-no-drag fixed right-4 z-30 ${
          viewMode === 'pill' ? 'bottom-3.5' : 'bottom-[72px] xl:bottom-3.5'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          multiple
          onChange={handleFiles}
          className="hidden"
        />

        {/* System Takeover + Soundscape + Local Playlist Popover */}
        <AnimatePresence>
          {libraryOpen && (
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 6 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={
                reduceMotion
                  ? { opacity: 0, transition: { duration: 0.12 } }
                  : {
                      opacity: 0,
                      scale: 0.96,
                      y: 4,
                      transition: { duration: 0.13, ease: [0.23, 1, 0.32, 1] },
                    }
              }
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              style={{ transformOrigin: 'bottom right' }}
              className="liquid-modal absolute bottom-full right-0 z-40 mb-2.5 flex w-[320px] flex-col justify-between gap-2.5 p-3.5 text-xs"
            >
            {/* System Media Takeover Section */}
            <div className="liquid-subcard space-y-2 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Radio
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSystemActive
                        ? 'text-[var(--status-success)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  />
                  <span className="truncate font-semibold text-[var(--text-primary)]">
                    {isSystemActive
                      ? `已接管 · ${systemMedia?.appName}`
                      : systemTakeoverEnabled
                        ? '本机音乐接管已开启'
                        : '本机音乐接管已关闭'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setSystemTakeoverEnabled(!systemTakeoverEnabled)}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium transition ${
                    systemTakeoverEnabled
                      ? 'liquid-pill-active'
                      : 'liquid-pill text-[var(--text-secondary)]'
                  }`}
                >
                  {systemTakeoverEnabled ? '自动接管中' : '开启接管'}
                </button>
              </div>

              {systemMedia?.available && sourceMode !== 'system' && (
                <button
                  type="button"
                  onClick={() => {
                    selectSystemMode();
                    setLibraryOpen(false);
                  }}
                  className="liquid-btn-primary w-full rounded-xl py-1 text-[11px] font-medium"
                >
                  切回正在播放：{systemMedia.title}
                </button>
              )}

              {systemMedia && !systemMedia.hasUniversalAdapter && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] px-2 py-1.5 text-[10px] text-[var(--text-muted)]">
                  <span className="min-w-0 flex-1 truncate" title={systemMedia.hint}>
                    装 media-control 解锁网易云/QQ/网页封面进度
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCommand}
                    className="liquid-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] text-[var(--text-primary)]"
                    title="复制 brew install media-control"
                  >
                    {copiedCmd ? (
                      <>
                        <Check className="h-2.5 w-2.5 text-[var(--status-success)]" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="h-2.5 w-2.5" />
                        brew命令
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <span className="font-semibold">内置声景与本地曲库</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="liquid-btn-primary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
                >
                  <FolderOpen className="h-3 w-3" />
                  导入音频
                </button>
                <button
                  type="button"
                  onClick={() => setLibraryOpen(false)}
                  className="liquid-pill rounded-full px-2.5 py-1 text-[11px]"
                >
                  完成
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {AMBIENT_PRESETS.map((preset) => {
                const active = sourceMode === 'ambient' && activeAmbientId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      selectAmbient(preset.id);
                      setLibraryOpen(false);
                    }}
                    className={`rounded-xl px-2.5 py-1.5 text-left text-[11px] font-medium transition ${
                      active ? 'liquid-pill-active' : 'liquid-subcard text-[var(--text-secondary)]'
                    }`}
                  >
                    {preset.title}
                  </button>
                );
              })}
            </div>

            {tracks.length > 0 && (
              <div className="max-h-24 space-y-1 overflow-y-auto py-0.5">
                {tracks.map((track) => {
                  const isCurrent = sourceMode === 'local' && activeTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      onClick={() => {
                        selectTrack(track.id);
                        setLibraryOpen(false);
                      }}
                      className={`group/trk flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-[11px] ${
                        isCurrent ? 'bg-[var(--accent-soft)] font-medium' : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span className="truncate">{track.title}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeTrack(track.id);
                        }}
                        className="text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                        title="移除曲目"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-2 pt-0.5 text-[var(--text-secondary)]">
              <Volume2 className="h-3.5 w-3.5 shrink-0" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="音量"
                className="minimal-range flex-1"
                style={{
                  background: `linear-gradient(to right, var(--track-fill) 0%, var(--track-fill) ${volume * 100}%, var(--track-bg) ${volume * 100}%, var(--track-bg) 100%)`,
                }}
              />
              <span className="tabular-nums w-7 text-right text-[10px]">
                {Math.round(volume * 100)}%
              </span>
            </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
        {/* === PILL MODE === */}
        {viewMode === 'pill' && (
          <motion.div
            key="pill"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 4 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={
              reduceMotion
                ? { opacity: 0, transition: { duration: 0.09 } }
                : { opacity: 0, scale: 0.96, y: 4, transition: { duration: 0.1, ease: [0.23, 1, 0.32, 1] } }
            }
            transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: 'bottom right' }}
            className="liquid-glass-chrome flex items-center gap-2 rounded-full p-1.5 pr-2.5 text-xs"
          >
            <button
              type="button"
              onClick={() => updateViewMode('compact')}
              title="恢复音乐播放器"
              className="flex items-center gap-2 rounded-full pr-1"
            >
              <CoverArtwork
                sizeClass="h-8 w-8 rounded-full"
                artworkUrl={artworkUrl}
                holdPreviousOnNull={isSystemActive}
              />
              {playing && (
                <span className="flex items-end gap-0.5">
                  <span className="eq-bar w-0.5 rounded-full bg-[var(--accent)]" />
                  <span
                    className="eq-bar w-0.5 rounded-full bg-[var(--accent)]"
                    style={{ animationDelay: '180ms' }}
                  />
                </span>
              )}
              <span className="max-w-24 truncate text-xs font-medium text-[var(--text-primary)]">
                {displayTitle}
              </span>
            </button>
            <button
              type="button"
              disabled={!canControl}
              onClick={togglePlay}
              title={canControl ? (playing ? '暂停' : '播放') : '当前来源暂不支持直接控制'}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-45"
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
              )}
            </button>
          </motion.div>
        )}

        {/* === COMPACT MODE (Reference Image 1) === */}
        {viewMode === 'compact' && (
          <motion.div
            key="compact"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 4 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={
              reduceMotion
                ? { opacity: 0, transition: { duration: 0.09 } }
                : { opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.1, ease: [0.23, 1, 0.32, 1] } }
            }
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: 'bottom right' }}
            className="liquid-glass-chrome group relative w-[312px] rounded-[26px] px-4 py-3.5"
          >
            <div className="pointer-events-none absolute -top-3 right-3 z-20 opacity-0 transition-opacity group-hover:opacity-100">
              <div className="liquid-glass-chrome pointer-events-auto flex items-center gap-0.5 rounded-full px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setLibraryOpen((v) => !v)}
                  title="系统音乐接管 / 声景与本地曲库"
                  className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <ListMusic className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => updateViewMode('expanded')}
                  title="展开播放器"
                  className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Maximize2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLibraryOpen(false);
                    updateViewMode('pill');
                  }}
                  title="最小化为胶囊"
                  className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Minus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div
                onClick={() => updateViewMode('expanded')}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                title="点击展开播放器"
              >
                <CoverArtwork
                  sizeClass="h-12 w-12 rounded-[14px]"
                  artworkUrl={artworkUrl}
                  holdPreviousOnNull={isSystemActive}
                />
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-medium leading-tight tracking-tight text-[var(--text-primary)]">
                    {displayTitle}
                  </div>
                  <div className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
                    {displaySubtitle}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={!canControl}
                  onClick={prevTrack}
                  className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35"
                  title="上一曲"
                >
                  <SkipBack className="h-4 w-4 fill-current" />
                </button>
                <button
                  type="button"
                  disabled={!canControl}
                  onClick={togglePlay}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-45"
                  title={canControl ? (playing ? '暂停' : '播放') : '需安装 media-control 控制浏览器'}
                >
                  {playing ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={!canControl}
                  onClick={nextTrack}
                  className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35"
                  title="下一曲"
                >
                  <SkipForward className="h-4 w-4 fill-current" />
                </button>
              </div>
            </div>

            <div className="mt-2.5">{progressBar}</div>
          </motion.div>
        )}

        {/* === EXPANDED MODE (Square editorial cover player with brush-wipe transition) === */}
        {viewMode === 'expanded' && (
          <motion.div
            key="expanded"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 4 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={
              reduceMotion
                ? { opacity: 0, transition: { duration: 0.09 } }
                : { opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.1, ease: [0.23, 1, 0.32, 1] } }
            }
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: 'bottom right' }}
            className="group relative"
          >
            <div className="pointer-events-none absolute -top-3 right-3 z-20 opacity-0 transition-opacity group-hover:opacity-100">
              <div className="liquid-glass-chrome pointer-events-auto flex items-center gap-0.5 rounded-full px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setLibraryOpen((v) => !v)}
                  title="系统音乐接管 / 声景与本地曲库"
                  className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <ListMusic className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => updateViewMode('compact')}
                  title="收起为紧凑条"
                  className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Minimize2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLibraryOpen(false);
                    updateViewMode('pill');
                  }}
                  title="最小化为胶囊"
                  className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Minus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <ExpandedMusicCard
              coverUrl={artworkUrl}
              avatarUrl={expandedAvatar}
              artistName={expandedArtist}
              handleText={expandedHandle}
              title={displayTitle}
              sourceBadge={expandedSourceBadge}
              playing={playing}
              liked={isLiked}
              currentTime={clampedTime}
              duration={safeDuration}
              hasDuration={hasDuration}
              canSeek={canSeek}
              canControl={canControl}
              leftTimeFallback={isSystemActive ? '实时同步' : '0:00'}
              rightTimeFallback={isSystemActive ? systemMedia?.appName : '—'}
              onTogglePlay={togglePlay}
              onPrev={prevTrack}
              onNext={nextTrack}
              onSeek={seek}
              onToggleLike={() => toggleLike(currentItemId)}
              onUploadClick={() => fileInputRef.current?.click()}
              onProfileClick={() => updateViewMode('compact')}
            />
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </>
  );
}
