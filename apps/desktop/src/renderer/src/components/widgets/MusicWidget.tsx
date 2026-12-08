import {
  FolderOpen,
  Heart,
  ListMusic,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
} from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { AMBIENT_PRESETS, useMediaStore } from '../../stores/mediaStore';
import { BentoCard } from './BentoCard';

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function CoverArtwork({ sizeClass }: { sizeClass: string }) {
  return (
    <div
      className={`${sizeClass} shrink-0 overflow-hidden shadow-sm`}
      style={{
        background:
          'radial-gradient(circle at 38% 58%, #ff6b4a 0%, #ff8ea3 28%, transparent 56%), radial-gradient(circle at 68% 42%, #38bdf8 0%, #2dd4bf 36%, transparent 64%), linear-gradient(155deg, #3b82f6 0%, #60a5fa 45%, #34d399 100%)',
      }}
    >
      <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
        <defs>
          <radialGradient id="peak-grad" cx="42%" cy="55%" r="55%">
            <stop offset="0%" stopColor="#ff5e3a" />
            <stop offset="45%" stopColor="#ff9bb3" />
            <stop offset="80%" stopColor="#7dd3fc" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M-5 80 C12 42, 26 16, 40 28 C54 40, 62 54, 85 80 Z"
          fill="url(#peak-grad)"
        />
        <path
          d="M28 80 C44 50, 56 38, 84 62 L84 80 Z"
          fill="rgba(16, 185, 129, 0.52)"
        />
      </svg>
    </div>
  );
}

export function MusicWidget() {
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
    systemMedia,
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

  const [expanded, setExpanded] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    : sourceMode === 'local' && activeTrack
      ? activeTrack.title
      : activePreset.title;
  const displaySubtitle = isSystemActive
    ? systemMedia!.artist || systemMedia!.appName
    : sourceMode === 'local' && activeTrack
      ? activeTrack.artist
      : activePreset.subtitle.split(' · ')[0];

  const safeDuration = duration > 0 ? duration : 100;
  const clampedTime = Math.min(currentTime, safeDuration);
  const pct = Math.max(0, Math.min(100, (clampedTime / safeDuration) * 100));
  const remaining = Math.max(0, safeDuration - clampedTime);

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addLocalFiles(e.target.files);
      setDrawerOpen(false);
    }
    e.target.value = '';
  };

  const progressBar = (
    <input
      type="range"
      min={0}
      max={safeDuration}
      step={1}
      value={clampedTime}
      onChange={(e) => seek(Number(e.target.value))}
      aria-label="播放进度"
      className="minimal-range w-full"
      style={{
        background: `linear-gradient(to right, var(--track-fill) 0%, var(--track-fill) ${pct}%, var(--track-bg) ${pct}%, var(--track-bg) 100%)`,
      }}
    />
  );

  return (
    <BentoCard widgetId="music" title="音乐播放器" icon={<ListMusic className="h-3.5 w-3.5" />} bare>
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        multiple
        onChange={handleFiles}
        className="hidden"
      />

      {/* Subtle hover-only top-right controls (expand/collapse + playlist drawer) */}
      <div className="absolute right-3.5 top-2.5 z-20 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          title="切换声景 / 导入本地音乐"
          className="rounded-full bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <ListMusic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          title={expanded ? '切换为紧凑模式' : '切换为展开模式'}
          className="rounded-full bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Library / Soundscape popover */}
      {drawerOpen && (
        <div className="liquid-modal absolute inset-3 z-30 flex flex-col justify-between p-3.5 text-xs">
          <div className="flex items-center justify-between pb-2">
            <span className="font-semibold">声景与本地曲库</span>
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
                onClick={() => setDrawerOpen(false)}
                className="liquid-pill rounded-full px-2.5 py-1 text-[11px]"
              >
                完成
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 py-1">
            {AMBIENT_PRESETS.map((preset) => {
              const active = sourceMode === 'ambient' && activeAmbientId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    selectAmbient(preset.id);
                    setDrawerOpen(false);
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
            <div className="max-h-16 space-y-1 overflow-y-auto py-1">
              {tracks.map((track) => {
                const isCurrent = sourceMode === 'local' && activeTrackId === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => {
                      selectTrack(track.id);
                      setDrawerOpen(false);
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
                      className="text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1 text-[var(--text-secondary)]">
            <Volume2 className="h-3.5 w-3.5 shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="minimal-range flex-1"
              style={{
                background: `linear-gradient(to right, var(--track-fill) 0%, var(--track-fill) ${volume * 100}%, var(--track-bg) ${volume * 100}%, var(--track-bg) 100%)`,
              }}
            />
            <span className="tabular-nums w-7 text-right text-[10px]">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* === COMPACT MODE (matching Reference Image 1) === */}
      {!expanded ? (
        <div className="flex h-full flex-col justify-between py-0.5">
          <div className="flex items-center justify-between gap-3">
            <div
              onClick={() => setExpanded(true)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
              title="点击展开播放器"
            >
              <CoverArtwork sizeClass="h-12 w-12 rounded-[14px]" />
              <div className="min-w-0">
                <div className="truncate text-[15px] font-medium leading-tight tracking-tight text-[var(--text-primary)]">
                  {displayTitle}
                </div>
                <div className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
                  {displaySubtitle}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={prevTrack}
                className="rounded-full p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                title="上一曲"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] hover:scale-[1.04] hover:opacity-90 active:scale-[0.92]"
                title={playing ? '暂停' : '播放'}
              >
                {playing ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={nextTrack}
                className="rounded-full p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                title="下一曲"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>
            </div>
          </div>

          <div className="pt-2">{progressBar}</div>
        </div>
      ) : (
        /* === EXPANDED MODE (matching Reference Image 2) === */
        <div className="flex h-full flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <div
              onClick={() => setExpanded(false)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5"
              title="点击收起播放器"
            >
              <CoverArtwork sizeClass="h-16 w-16 rounded-[16px]" />
              <div className="min-w-0">
                <div className="truncate text-[16px] font-medium leading-tight tracking-tight text-[var(--text-primary)]">
                  {displayTitle}
                </div>
                <div className="mt-1 truncate text-[13px] text-[var(--text-secondary)]">
                  {displaySubtitle}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleLike(currentItemId)}
              title={isLiked ? '取消收藏' : '收藏'}
              className="mr-1 rounded-full p-1.5 hover:bg-[var(--bg-hover)]"
            >
              <Heart
                className={`h-5 w-5 transition ${
                  isLiked
                    ? 'animate-tactile-pop fill-rose-500 text-rose-500'
                    : 'text-[var(--text-secondary)]'
                }`}
              />
            </button>
          </div>

          <div className="space-y-1.5">
            {progressBar}
            <div className="tabular-nums flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
              <span>{formatClock(clampedTime)}</span>
              <span>-{formatClock(remaining)}</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-7 pb-0.5">
            <button
              type="button"
              onClick={prevTrack}
              className="rounded-full p-2 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="上一曲"
            >
              <SkipBack className="h-5 w-5 fill-current" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              className="flex h-13 w-13 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] hover:scale-[1.04] hover:opacity-90 active:scale-[0.92]"
              title={playing ? '暂停' : '播放'}
            >
              {playing ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={nextTrack}
              className="rounded-full p-2 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="下一曲"
            >
              <SkipForward className="h-5 w-5 fill-current" />
            </button>
          </div>
        </div>
      )}
    </BentoCard>
  );
}
