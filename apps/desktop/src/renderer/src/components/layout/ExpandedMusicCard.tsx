import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { Heart, Music2, Pause, Play, SkipBack, SkipForward, Upload } from 'lucide-react';
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import albumArt from '../../assets/music/album-art.png';
import forestArt from '../../assets/music/album-forest.png';
import riverArt from '../../assets/music/album-river.png';
import avatarImg from '../../assets/music/avatar.png';
import type { AmbientSoundId } from '../../stores/mediaStore';
import './ExpandedMusicCard.css';

export const DEFAULT_MUSIC_AVATAR = avatarImg;

const FALLBACK_COVERS = [albumArt, riverArt, forestArt] as const;

const AMBIENT_COVER_MAP: Record<AmbientSoundId, string> = {
  rain: albumArt,
  ocean: riverArt,
  lofi: forestArt,
  pink: riverArt,
};

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function resolveMusicCoverArt(params: {
  sourceMode: 'system' | 'ambient' | 'local';
  activeAmbientId: AmbientSoundId;
  activeTrackIndex: number;
  systemArtworkUrl?: string | null;
  systemSeed?: string;
}): string {
  const { sourceMode, activeAmbientId, activeTrackIndex, systemArtworkUrl, systemSeed } = params;
  if (sourceMode === 'system') {
    if (systemArtworkUrl) return systemArtworkUrl;
    const idx = systemSeed ? hashSeed(systemSeed) % FALLBACK_COVERS.length : 0;
    return FALLBACK_COVERS[idx];
  }
  if (sourceMode === 'ambient') {
    return AMBIENT_COVER_MAP[activeAmbientId] ?? albumArt;
  }
  return FALLBACK_COVERS[Math.max(0, activeTrackIndex) % FALLBACK_COVERS.length];
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

type BrushMark = {
  yOffset: number;
  length: number;
  thickness: number;
  push: number;
};

type CoverLobe = {
  width: number;
  height: number;
  offset: number;
  y: number;
  phase: number;
  marks: BrushMark[];
};

type CoverTransition = {
  id: number;
  image: string;
  direction: number;
  duration: number;
  ease: [number, number, number, number];
  lobes: CoverLobe[];
};

const between = (min: number, max: number) => min + Math.random() * (max - min);

const createCoverTransition = (id: number, image: string, direction: number): CoverTransition => ({
  id,
  image,
  direction,
  duration: between(2.7, 3.4),
  ease: [between(0.18, 0.35), between(0, 0.12), between(0.15, 0.35), 1],
  lobes: [12, 38, 66, 91].map((y) => ({
    width: between(18, 25),
    height: between(22, 34),
    offset: between(3, 10),
    y: y + between(-5, 5),
    phase: between(0, Math.PI * 2),
    marks: Array.from({ length: 5 }, () => ({
      yOffset: between(-0.75, 0.75),
      length: between(0.6, 1.4),
      thickness: between(0.2, 0.5),
      push: between(0.1, 0.7),
    })),
  })),
});

function CoverLayer({
  layer,
  reduced,
  onDone,
}: {
  layer: CoverTransition;
  reduced: boolean | null;
  onDone: (layer: CoverTransition) => void;
}) {
  const progress = useMotionValue(0);
  const mask = useTransform(progress, (p) => {
    const edge = 137 - p * 207;
    const forward = layer.direction > 0;
    const x = forward ? edge : 100 - edge;
    const side = forward ? -1 : 1;
    const direction = forward ? 'to right' : 'to left';
    const motionEnvelope = Math.sin(Math.PI * p);

    const lobes = layer.lobes.map((lobe) => {
      const drift = Math.sin(p * Math.PI * 2 + lobe.phase) * 4 * motionEnvelope;
      return `radial-gradient(ellipse ${lobe.width}% ${lobe.height}% at ${x + side * (lobe.offset + drift)}% ${lobe.y}%, black 98%, transparent 100%)`;
    });

    const brushMarks = layer.lobes.flatMap((lobe) => {
      const drift = Math.sin(p * Math.PI * 2 + lobe.phase) * 4 * motionEnvelope;
      return lobe.marks.map((mark) => {
        const rim = lobe.offset + drift + lobe.width * Math.sqrt(1 - mark.yOffset ** 2);
        const markX = x + side * (rim + mark.push);
        const markY = lobe.y + lobe.height * mark.yOffset;
        return `radial-gradient(ellipse ${mark.length}% ${mark.thickness}% at ${markX}% ${markY}%, black 55%, transparent 100%)`;
      });
    });

    return [
      ...lobes,
      ...brushMarks,
      `linear-gradient(${direction}, transparent ${edge}%, black ${edge + 0.4}%)`,
    ].join(', ');
  });

  useEffect(() => {
    const controls = animate(progress, 1, {
      duration: reduced ? 0 : layer.duration,
      ease: layer.ease,
      onComplete: () => onDone(layer),
    });
    return () => controls.stop();
  }, [progress, layer, reduced, onDone]);

  return (
    <motion.img
      className="mp-cover"
      src={layer.image}
      alt=""
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    />
  );
}

export interface ExpandedMusicCardProps {
  coverUrl: string;
  avatarUrl: string;
  artistName: string;
  handleText: string;
  title: string;
  sourceBadge: string;
  playing: boolean;
  liked: boolean;
  currentTime: number;
  duration: number;
  hasDuration: boolean;
  canSeek: boolean;
  canControl: boolean;
  leftTimeFallback?: string;
  rightTimeFallback?: string;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleLike: () => void;
  onUploadClick: () => void;
  onProfileClick: () => void;
}

export function ExpandedMusicCard({
  coverUrl,
  avatarUrl,
  artistName,
  handleText,
  title,
  sourceBadge,
  playing,
  liked,
  currentTime,
  duration,
  hasDuration,
  canSeek,
  canControl,
  leftTimeFallback = '0:00',
  rightTimeFallback = '—',
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  onUploadClick,
  onProfileClick,
}: ExpandedMusicCardProps) {
  const reduced = useReducedMotion();
  const [baseCover, setBaseCover] = useState(coverUrl);
  const [coverLayers, setCoverLayers] = useState<CoverTransition[]>([]);
  const nextCoverIdRef = useRef(0);
  const completedCoverIdRef = useRef(0);
  const lastTargetCoverRef = useRef(coverUrl);
  const pendingDirectionRef = useRef(1);

  useEffect(() => {
    [albumArt, riverArt, forestArt, avatarImg].forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  useEffect(() => {
    if (!coverUrl || coverUrl === lastTargetCoverRef.current) return;
    lastTargetCoverRef.current = coverUrl;
    const dir = pendingDirectionRef.current;
    pendingDirectionRef.current = 1;
    const layer = createCoverTransition(++nextCoverIdRef.current, coverUrl, dir);
    setCoverLayers((layers) => [...layers, layer]);
  }, [coverUrl]);

  const finishCover = useCallback((layer: CoverTransition) => {
    if (layer.id < completedCoverIdRef.current) return;
    completedCoverIdRef.current = layer.id;
    setBaseCover(layer.image);
    setCoverLayers((layers) => layers.filter((item) => item.id > layer.id));
  }, []);

  const handlePrev = () => {
    pendingDirectionRef.current = -1;
    onPrev();
  };

  const handleNext = () => {
    pendingDirectionRef.current = 1;
    onNext();
  };

  const safeDuration = hasDuration ? duration : 0;
  const clampedTime = hasDuration ? Math.min(currentTime, safeDuration) : 0;
  const pct = hasDuration && safeDuration > 0 ? Math.max(0, Math.min(100, (clampedTime / safeDuration) * 100)) : 0;
  const press = reduced ? {} : { scale: 0.9 };

  return (
    <motion.section
      className="mp-card"
      aria-label="音乐播放器"
      initial={reduced ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <img className="mp-cover" src={baseCover} alt="" />
      {coverLayers.map((layer) => (
        <CoverLayer key={layer.id} layer={layer} reduced={reduced} onDone={finishCover} />
      ))}

      <div className="mp-shade" />

      <header className="mp-header">
        <button
          type="button"
          className="mp-profile"
          onClick={onProfileClick}
          title="点击收起为紧凑条"
        >
          <img src={avatarUrl} alt="" />
          <div>
            <strong>{artistName}</strong>
            <span>{handleText}</span>
          </div>
        </button>

        <div className="mp-actions">
          <motion.button
            type="button"
            whileTap={press}
            className="mp-icon"
            aria-label="导入本地音频"
            title="导入本地音频"
            onClick={onUploadClick}
          >
            <Upload size={18} />
          </motion.button>
          <motion.button
            type="button"
            whileTap={press}
            className={`mp-icon ${liked ? 'mp-liked' : ''}`}
            aria-label={liked ? '取消收藏' : '收藏'}
            aria-pressed={liked}
            title={liked ? '取消收藏' : '收藏'}
            onClick={onToggleLike}
          >
            <Heart size={19} fill={liked ? 'currentColor' : 'none'} />
          </motion.button>
        </div>
      </header>

      <div className="mp-bottom">
        <div className="mp-track">
          <strong title={title}>{title}</strong>
          <span>
            <Music2 size={11} /> {sourceBadge}
          </span>
        </div>

        <div className="mp-times">
          {hasDuration ? (
            <>
              <span>{formatClock(clampedTime)}</span>
              <span>{formatClock(safeDuration)}</span>
            </>
          ) : (
            <>
              <span>{leftTimeFallback}</span>
              <span>{rightTimeFallback}</span>
            </>
          )}
        </div>

        <input
          className="mp-progress"
          type="range"
          aria-label="播放进度"
          min={0}
          max={safeDuration}
          step={0.1}
          value={clampedTime}
          disabled={!canSeek}
          onChange={(e) => onSeek(Number(e.target.value))}
          style={{ '--mp-progress': `${pct}%` } as CSSProperties}
        />

        <div className="mp-controls">
          <motion.button
            type="button"
            whileTap={press}
            disabled={!canControl}
            className="mp-control"
            aria-label="上一首"
            title="上一曲"
            onClick={handlePrev}
          >
            <SkipBack size={20} fill="currentColor" />
          </motion.button>

          <motion.button
            type="button"
            whileTap={press}
            disabled={!canControl}
            className="mp-control mp-play"
            aria-label={playing ? '暂停' : '播放'}
            title={canControl ? (playing ? '暂停' : '播放') : '需安装 media-control 控制浏览器'}
            onClick={onTogglePlay}
          >
            {playing ? (
              <Pause size={23} fill="currentColor" />
            ) : (
              <Play size={23} fill="currentColor" className="ml-0.5" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={press}
            disabled={!canControl}
            className="mp-control"
            aria-label="下一首"
            title="下一曲"
            onClick={handleNext}
          >
            <SkipForward size={20} fill="currentColor" />
          </motion.button>
        </div>
      </div>
    </motion.section>
  );
}
