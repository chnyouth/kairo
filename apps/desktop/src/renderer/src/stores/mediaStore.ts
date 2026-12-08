import { create } from 'zustand';

export type AmbientSoundId = 'rain' | 'ocean' | 'lofi' | 'pink';

export type SystemMediaSource =
  | 'media-control'
  | 'apple-music'
  | 'spotify'
  | 'netease'
  | 'qqmusic'
  | 'browser'
  | 'windows-smtc';

export interface SystemMediaSnapshot {
  available: boolean;
  source: SystemMediaSource | null;
  appName: string;
  title: string;
  artist: string;
  album: string;
  playing: boolean;
  position: number;
  duration: number;
  artworkDataUrl: string | null;
  canSeek: boolean;
  canControl: boolean;
  hasUniversalAdapter: boolean;
  streamActive: boolean;
  hint?: string;
}

const STORAGE_SYSTEM_TAKEOVER = 'bentodesk.systemMediaTakeover';

function readTakeoverPref(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_SYSTEM_TAKEOVER);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function writeTakeoverPref(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_SYSTEM_TAKEOVER, String(enabled));
  } catch {
    // ignore storage errors
  }
}

export interface AmbientPreset {
  id: AmbientSoundId;
  title: string;
  subtitle: string;
  accent: string;
  duration: number;
}

export interface LocalAudioTrack {
  id: string;
  title: string;
  artist: string;
  url: string;
  duration: number;
}

export const AMBIENT_PRESETS: AmbientPreset[] = [
  { id: 'rain', title: 'Cabra Field', subtitle: 'Side B · 夜雨声景', accent: '#3b82f6', duration: 214 },
  { id: 'ocean', title: 'Coastal Tide', subtitle: 'Side A · 海浪潮汐', accent: '#14b8a6', duration: 240 },
  { id: 'lofi', title: 'Warm Horizon', subtitle: 'Focus Pad · 深空和弦', accent: '#6366f1', duration: 196 },
  { id: 'pink', title: 'Pure Focus', subtitle: 'White Noise · 专注粉噪', accent: '#ec4899', duration: 180 },
];

let audioCtx: AudioContext | null = null;
let ambientMasterGain: GainNode | null = null;
let stopAmbientCleanup: (() => void) | null = null;
let htmlAudio: HTMLAudioElement | null = null;
let ambientTimer: ReturnType<typeof setInterval> | null = null;

function ensureAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function createNoiseBuffer(ctx: AudioContext, type: 'white' | 'pink' | 'brown', seconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'white') {
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  if (type === 'pink') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  let lastOut = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    data[i] = (lastOut + 0.02 * white) / 1.02;
    lastOut = data[i];
    data[i] *= 3.2;
  }
  return buffer;
}

function stopAmbientTicker(): void {
  if (ambientTimer) {
    clearInterval(ambientTimer);
    ambientTimer = null;
  }
}

function stopAmbientEngine(): void {
  stopAmbientTicker();
  if (stopAmbientCleanup) {
    stopAmbientCleanup();
    stopAmbientCleanup = null;
  }
  ambientMasterGain = null;
}

function startAmbientEngine(presetId: AmbientSoundId, volume: number): void {
  stopAmbientEngine();
  const ctx = ensureAudioContext();
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.0001, volume * 0.55), ctx.currentTime);
  master.connect(ctx.destination);
  ambientMasterGain = master;

  const nodesToStop: Array<{ stop: () => void; disconnect: () => void }> = [];
  const extraDisconnect: AudioNode[] = [master];

  if (presetId === 'rain') {
    const source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(ctx, 'pink', 5);
    source.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1150;
    bandpass.Q.value = 0.55;

    const highshelf = ctx.createBiquadFilter();
    highshelf.type = 'highshelf';
    highshelf.frequency.value = 3800;
    highshelf.gain.value = -8;

    source.connect(bandpass);
    bandpass.connect(highshelf);
    highshelf.connect(master);
    source.start();
    nodesToStop.push(source);
    extraDisconnect.push(bandpass, highshelf);
  } else if (presetId === 'ocean') {
    const source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(ctx, 'brown', 6);
    source.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 460;

    const waveGain = ctx.createGain();
    waveGain.gain.value = 0.55;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.35;

    lfo.connect(lfoGain);
    lfoGain.connect(waveGain.gain);

    source.connect(lowpass);
    lowpass.connect(waveGain);
    waveGain.connect(master);
    source.start();
    lfo.start();
    nodesToStop.push(source, lfo);
    extraDisconnect.push(lowpass, waveGain, lfoGain);
  } else if (presetId === 'lofi') {
    const freqs = [174.61, 220.0, 261.63, 329.63, 392.0];
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 680;
    padFilter.connect(master);
    extraDisconnect.push(padFilter);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (idx - 2) * 5;
      const g = ctx.createGain();
      g.gain.value = 0.14;
      osc.connect(g);
      g.connect(padFilter);
      osc.start();
      nodesToStop.push(osc);
      extraDisconnect.push(g);
    });
  } else {
    const source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(ctx, 'pink', 4);
    source.loop = true;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 2400;
    source.connect(lowpass);
    lowpass.connect(master);
    source.start();
    nodesToStop.push(source);
    extraDisconnect.push(lowpass);
  }

  stopAmbientCleanup = () => {
    for (const n of nodesToStop) {
      try {
        n.stop();
        n.disconnect();
      } catch {
        // ignore
      }
    }
    for (const node of extraDisconnect) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
  };
}

function ensureHtmlAudio(
  onTimeUpdate: (currentTime: number, duration: number) => void,
  onEnded: () => void,
): HTMLAudioElement {
  if (!htmlAudio) {
    htmlAudio = new Audio();
    htmlAudio.addEventListener('timeupdate', () => {
      if (htmlAudio) {
        onTimeUpdate(
          htmlAudio.currentTime || 0,
          Number.isFinite(htmlAudio.duration) ? htmlAudio.duration : 0,
        );
      }
    });
    htmlAudio.addEventListener('ended', () => onEnded());
  }
  return htmlAudio;
}

interface MediaState {
  sourceMode: 'system' | 'ambient' | 'local';
  playing: boolean;
  activeAmbientId: AmbientSoundId;
  tracks: LocalAudioTrack[];
  activeTrackId: string | null;
  likedIds: string[];
  volume: number;
  currentTime: number;
  duration: number;
  systemTakeoverEnabled: boolean;
  systemMedia: SystemMediaSnapshot | null;
  lastSystemPollAt: number;

  setSystemTakeoverEnabled: (enabled: boolean) => void;
  selectSystemMode: () => void;
  applySystemSnapshot: (snapshot: SystemMediaSnapshot, fromPush?: boolean) => void;
  pollSystemMedia: () => Promise<void>;
  tickSystemProgress: () => void;
  selectAmbient: (id: AmbientSoundId) => void;
  addLocalFiles: (files: FileList) => void;
  selectTrack: (trackId: string) => void;
  removeTrack: (trackId: string) => void;
  togglePlay: () => void;
  toggleLike: (id: string) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
}

export const useMediaStore = create<MediaState>((set, get) => {
  const startAmbientTicker = () => {
    stopAmbientTicker();
    ambientTimer = setInterval(() => {
      const s = get();
      if (!s.playing || s.sourceMode !== 'ambient') return;
      const nextTime = s.currentTime + 1 >= s.duration ? 0 : s.currentTime + 1;
      set({ currentTime: nextTime });
    }, 1000);
  };

  let pollingInFlight = false;
  let ignorePollPlayingUntil = 0;
  let consecutiveEmptyPolls = 0;

  return {
    sourceMode: 'ambient',
    playing: false,
    activeAmbientId: 'rain',
    tracks: [],
    activeTrackId: null,
    likedIds: [],
    volume: 0.65,
    currentTime: 52,
    duration: AMBIENT_PRESETS[0].duration,
    systemTakeoverEnabled: readTakeoverPref(),
    systemMedia: null,
    lastSystemPollAt: 0,

    setSystemTakeoverEnabled: (enabled) => {
      writeTakeoverPref(enabled);
      set({ systemTakeoverEnabled: enabled });
      if (!enabled && get().sourceMode === 'system') {
        const preset =
          AMBIENT_PRESETS.find((p) => p.id === get().activeAmbientId) ?? AMBIENT_PRESETS[0];
        set({
          sourceMode: 'ambient',
          playing: false,
          currentTime: 0,
          duration: preset.duration,
        });
      } else if (enabled) {
        void get().pollSystemMedia();
      }
    },

    selectSystemMode: () => {
      stopAmbientEngine();
      if (htmlAudio) {
        htmlAudio.pause();
      }
      const sys = get().systemMedia;
      set({
        sourceMode: 'system',
        playing: sys?.available ? sys.playing : false,
        currentTime: sys?.available ? sys.position : 0,
        duration: sys?.available ? sys.duration : 0,
      });
      void get().pollSystemMedia();
    },

    applySystemSnapshot: (incoming, fromPush = false) => {
      const state = get();
      const now = Date.now();
      const prev = state.systemMedia;

      if (!state.systemTakeoverEnabled) {
        if (
          !prev ||
          prev.available !== incoming.available ||
          prev.title !== incoming.title ||
          prev.playing !== incoming.playing ||
          prev.streamActive !== incoming.streamActive
        ) {
          set({ systemMedia: incoming, lastSystemPollAt: now });
        }
        return;
      }

      // Guard against transient empty polls wiping active system playback info
      if (!incoming.available) {
        if (state.sourceMode === 'system' && prev?.available) {
          if (!fromPush) {
            consecutiveEmptyPolls += 1;
            if (consecutiveEmptyPolls < 2) {
              return;
            }
          }
          consecutiveEmptyPolls = 0;
          set({
            systemMedia: incoming,
            lastSystemPollAt: now,
            playing: false,
            currentTime: 0,
            duration: 0,
          });
          return;
        }
        consecutiveEmptyPolls = 0;
        if (
          !prev ||
          prev.available !== incoming.available ||
          prev.streamActive !== incoming.streamActive ||
          prev.hasUniversalAdapter !== incoming.hasUniversalAdapter
        ) {
          set({ systemMedia: incoming, lastSystemPollAt: now });
        }
        return;
      }

      consecutiveEmptyPolls = 0;

      // Preserve existing cover artwork if a tick for the same track omits artworkDataUrl
      const isSameTrack =
        Boolean(prev?.available) &&
        prev?.source === incoming.source &&
        prev?.title === incoming.title &&
        prev?.artist === incoming.artist;
      const resolvedArtwork =
        incoming.artworkDataUrl || (isSameTrack ? prev?.artworkDataUrl ?? null : null);
      const snapshot: SystemMediaSnapshot =
        resolvedArtwork === incoming.artworkDataUrl
          ? incoming
          : { ...incoming, artworkDataUrl: resolvedArtwork };

      // Prevent stale pre-click poll from bouncing play/pause icon back
      const resolvedPlaying =
        !fromPush && now < ignorePollPlayingUntil ? state.playing : snapshot.playing;

      const isLocalAudioActive = state.sourceMode !== 'system' && state.playing;
      if (state.sourceMode === 'system' || (resolvedPlaying && !isLocalAudioActive)) {
        // Shallow-equal skip to avoid unnecessary Zustand updates / UI re-renders
        if (
          state.sourceMode === 'system' &&
          prev &&
          prev.available === snapshot.available &&
          prev.source === snapshot.source &&
          prev.appName === snapshot.appName &&
          prev.title === snapshot.title &&
          prev.artist === snapshot.artist &&
          prev.album === snapshot.album &&
          prev.artworkDataUrl === snapshot.artworkDataUrl &&
          prev.canSeek === snapshot.canSeek &&
          prev.canControl === snapshot.canControl &&
          prev.streamActive === snapshot.streamActive &&
          state.playing === resolvedPlaying &&
          Math.abs(state.currentTime - snapshot.position) < 1.2 &&
          Math.floor(state.duration) === Math.floor(snapshot.duration)
        ) {
          return;
        }

        stopAmbientEngine();
        if (htmlAudio) htmlAudio.pause();
        set({
          sourceMode: 'system',
          systemMedia: snapshot,
          lastSystemPollAt: now,
          playing: resolvedPlaying,
          currentTime: snapshot.position,
          duration: snapshot.duration,
        });
        return;
      }

      set({ systemMedia: snapshot, lastSystemPollAt: now });
    },

    pollSystemMedia: async () => {
      const getSnapshot = window.workbench?.getSystemNowPlaying;
      if (!getSnapshot || pollingInFlight) return;
      pollingInFlight = true;
      try {
        const snapshot = await getSnapshot();
        get().applySystemSnapshot(snapshot, false);
      } catch {
        // ignore transient poll failures
      } finally {
        pollingInFlight = false;
      }
    },

    tickSystemProgress: () => {
      const s = get();
      if (s.sourceMode !== 'system' || !s.playing || s.duration <= 0) return;
      const next = Math.min(s.duration, s.currentTime + 1);
      set({ currentTime: next });
    },

    selectAmbient: (id) => {
      if (htmlAudio) {
        htmlAudio.pause();
      }
      const preset = AMBIENT_PRESETS.find((p) => p.id === id) ?? AMBIENT_PRESETS[0];
      startAmbientEngine(id, get().volume);
      set({
        sourceMode: 'ambient',
        activeAmbientId: id,
        playing: true,
        currentTime: 0,
        duration: preset.duration,
      });
      startAmbientTicker();
    },

    addLocalFiles: (files) => {
      const added: LocalAudioTrack[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        added.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          title: cleanName,
          artist: '本地音频',
          url: URL.createObjectURL(file),
          duration: 0,
        });
      }
      if (added.length === 0) return;

      set({ tracks: [...get().tracks, ...added] });
      get().selectTrack(added[0].id);
    },

    selectTrack: (trackId) => {
      const track = get().tracks.find((t) => t.id === trackId);
      if (!track) return;
      stopAmbientEngine();

      const audio = ensureHtmlAudio(
        (ct, dur) => set({ currentTime: ct, duration: dur }),
        () => get().nextTrack(),
      );
      audio.src = track.url;
      audio.volume = get().volume;
      void audio.play().catch(() => {
        set({ playing: false });
      });

      set({
        sourceMode: 'local',
        activeTrackId: track.id,
        playing: true,
        currentTime: 0,
        duration: track.duration,
      });
    },

    removeTrack: (trackId) => {
      const state = get();
      const target = state.tracks.find((t) => t.id === trackId);
      if (target) {
        URL.revokeObjectURL(target.url);
      }
      const nextTracks = state.tracks.filter((t) => t.id !== trackId);
      if (state.activeTrackId === trackId) {
        if (htmlAudio) htmlAudio.pause();
        if (nextTracks.length > 0) {
          set({ tracks: nextTracks });
          get().selectTrack(nextTracks[0].id);
        } else {
          set({
            tracks: [],
            activeTrackId: null,
            sourceMode: 'ambient',
            playing: false,
            currentTime: 0,
            duration: AMBIENT_PRESETS[0].duration,
          });
        }
      } else {
        set({ tracks: nextTracks });
      }
    },

    togglePlay: () => {
      const state = get();
      if (state.sourceMode === 'system') {
        const nextPlaying = !state.playing;
        ignorePollPlayingUntil = Date.now() + 550;
        set({ playing: nextPlaying });
        void window.workbench?.controlSystemMedia('toggle').then(() => {
          if (!get().systemMedia?.streamActive) {
            setTimeout(() => void get().pollSystemMedia(), 350);
          }
        });
        return;
      }

      if (state.sourceMode === 'ambient') {
        if (state.playing) {
          stopAmbientEngine();
          set({ playing: false });
        } else {
          startAmbientEngine(state.activeAmbientId, state.volume);
          set({ playing: true });
          startAmbientTicker();
        }
        return;
      }

      const audio = ensureHtmlAudio(
        (ct, dur) => set({ currentTime: ct, duration: dur }),
        () => get().nextTrack(),
      );
      if (state.playing) {
        audio.pause();
        set({ playing: false });
      } else {
        if (!audio.src && state.tracks.length > 0) {
          get().selectTrack(state.activeTrackId ?? state.tracks[0].id);
          return;
        }
        void audio.play().catch(() => {});
        set({ playing: true });
      }
    },

    toggleLike: (id) => {
      const current = get().likedIds;
      set({
        likedIds: current.includes(id)
          ? current.filter((item) => item !== id)
          : [...current, id],
      });
    },

    nextTrack: () => {
      const state = get();
      if (state.sourceMode === 'system') {
        void window.workbench?.controlSystemMedia('next').then(() => {
          if (!get().systemMedia?.streamActive) {
            setTimeout(() => void get().pollSystemMedia(), 450);
          }
        });
        return;
      }
      if (state.sourceMode === 'ambient') {
        const idx = AMBIENT_PRESETS.findIndex((p) => p.id === state.activeAmbientId);
        const next = AMBIENT_PRESETS[(idx + 1) % AMBIENT_PRESETS.length];
        get().selectAmbient(next.id);
        return;
      }
      if (state.tracks.length === 0) return;
      const idx = state.tracks.findIndex((t) => t.id === state.activeTrackId);
      const next = state.tracks[(idx + 1) % state.tracks.length];
      get().selectTrack(next.id);
    },

    prevTrack: () => {
      const state = get();
      if (state.sourceMode === 'system') {
        void window.workbench?.controlSystemMedia('previous').then(() => {
          if (!get().systemMedia?.streamActive) {
            setTimeout(() => void get().pollSystemMedia(), 450);
          }
        });
        return;
      }
      if (state.sourceMode === 'ambient') {
        const idx = AMBIENT_PRESETS.findIndex((p) => p.id === state.activeAmbientId);
        const prev = AMBIENT_PRESETS[(idx - 1 + AMBIENT_PRESETS.length) % AMBIENT_PRESETS.length];
        get().selectAmbient(prev.id);
        return;
      }
      if (state.tracks.length === 0) return;
      const idx = state.tracks.findIndex((t) => t.id === state.activeTrackId);
      const prev = state.tracks[(idx - 1 + state.tracks.length) % state.tracks.length];
      get().selectTrack(prev.id);
    },

    seek: (seconds) => {
      const state = get();
      const clamped = Math.max(0, Math.min(state.duration || 0, seconds));
      if (state.sourceMode === 'system') {
        if (!state.systemMedia?.canSeek) return;
        set({ currentTime: clamped });
        void window.workbench?.controlSystemMedia('seek', clamped).then(() => {
          if (!get().systemMedia?.streamActive) {
            setTimeout(() => void get().pollSystemMedia(), 350);
          }
        });
        return;
      }
      if (state.sourceMode === 'local' && htmlAudio) {
        htmlAudio.currentTime = clamped;
      }
      set({ currentTime: clamped });
    },

    setVolume: (vol) => {
      const clamped = Math.max(0, Math.min(1, vol));
      set({ volume: clamped });
      if (htmlAudio) {
        htmlAudio.volume = clamped;
      }
      if (ambientMasterGain && audioCtx) {
        ambientMasterGain.gain.setTargetAtTime(
          Math.max(0.0001, clamped * 0.55),
          audioCtx.currentTime,
          0.03,
        );
      }
    },
  };
});
