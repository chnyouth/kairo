import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { type BrowserWindow, nativeImage } from 'electron';

const execFileAsync = promisify(execFile);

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

export type SystemMediaControlAction = 'toggle' | 'play' | 'pause' | 'next' | 'previous' | 'seek';

const EMPTY_SNAPSHOT_BASE: Omit<SystemMediaSnapshot, 'hasUniversalAdapter' | 'streamActive'> = {
  available: false,
  source: null,
  appName: '',
  title: '',
  artist: '',
  album: '',
  playing: false,
  position: 0,
  duration: 0,
  artworkDataUrl: null,
  canSeek: false,
  canControl: false,
};

function emptySnapshot(
  hasUniversalAdapter: boolean,
  hint?: string,
  streamActive = false,
): SystemMediaSnapshot {
  return {
    ...EMPTY_SNAPSHOT_BASE,
    hasUniversalAdapter,
    streamActive,
    ...(hint ? { hint } : {}),
  };
}

let cachedMediaControlBin: string | null | undefined;
let lastMediaControlProbeAt = 0;
let lastActiveSource: SystemMediaSource | null = null;
const permissionBlockedUntil = new Map<string, number>();

// LRU cache of compressed (max 160px JPEG) cover artworks keyed by trackKey
const MAX_ARTWORK_CACHE = 40;
const artworkCache = new Map<string, { fingerprint: string; dataUrl: string }>();
const pendingAppleArtKeys = new Set<string>();

// Real-time `media-control stream` daemon state (macOS)
let windowGetter: (() => BrowserWindow | null) | null = null;
let streamProc: ChildProcess | null = null;
let streamRunning = false;
let streamRestartCount = 0;
let streamRestartTimer: ReturnType<typeof setTimeout> | null = null;
let emptyClearTimer: ReturnType<typeof setTimeout> | null = null;
let watcherStopped = false;
let latestStreamSnapshot: SystemMediaSnapshot | null = null;
let latestStreamReceivedAt = 0;

function computeBase64Fingerprint(rawBase64: string): string {
  return `${rawBase64.length}:${rawBase64.slice(0, 64)}:${rawBase64.slice(-32)}`;
}

function getCachedArtwork(trackKey: string): string | null {
  const entry = artworkCache.get(trackKey);
  if (!entry) return null;
  // Refresh LRU order
  artworkCache.delete(trackKey);
  artworkCache.set(trackKey, entry);
  return entry.dataUrl;
}

function setCachedArtwork(trackKey: string, fingerprint: string, dataUrl: string): void {
  if (artworkCache.has(trackKey)) {
    artworkCache.delete(trackKey);
  }
  artworkCache.set(trackKey, { fingerprint, dataUrl });
  if (artworkCache.size > MAX_ARTWORK_CACHE) {
    const oldest = artworkCache.keys().next().value;
    if (oldest) artworkCache.delete(oldest);
  }
}

function downscaleBufferAndCacheArtwork(
  trackKey: string,
  buf: Buffer,
  fingerprint: string,
  mimeFallback = 'image/jpeg',
): string | null {
  if (buf.length < 16) return null;
  const cached = artworkCache.get(trackKey);
  if (cached && cached.fingerprint === fingerprint) {
    artworkCache.delete(trackKey);
    artworkCache.set(trackKey, cached);
    return cached.dataUrl;
  }

  let dataUrl: string;
  try {
    const img = nativeImage.createFromBuffer(buf);
    if (!img.isEmpty()) {
      const { width, height } = img.getSize();
      const target =
        width > 160 || height > 160
          ? img.resize({ width: 160, height: 160, quality: 'good' })
          : img;
      const jpegBuf = target.toJPEG(82);
      dataUrl = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
    } else {
      dataUrl = `data:${mimeFallback};base64,${buf.toString('base64')}`;
    }
  } catch {
    dataUrl = `data:${mimeFallback};base64,${buf.toString('base64')}`;
  }

  setCachedArtwork(trackKey, fingerprint, dataUrl);
  return dataUrl;
}

function downscaleAndCacheArtwork(
  trackKey: string,
  rawBase64: string,
  mimeFallback = 'image/jpeg',
): string | null {
  if (!rawBase64) return null;
  const fingerprint = computeBase64Fingerprint(rawBase64);
  const cached = artworkCache.get(trackKey);
  if (cached && cached.fingerprint === fingerprint) {
    artworkCache.delete(trackKey);
    artworkCache.set(trackKey, cached);
    return cached.dataUrl;
  }
  try {
    const buf = Buffer.from(rawBase64, 'base64');
    return downscaleBufferAndCacheArtwork(trackKey, buf, fingerprint, mimeFallback);
  } catch {
    return `data:${mimeFallback};base64,${rawBase64}`;
  }
}

function emitSystemMediaUpdate(snapshot: SystemMediaSnapshot): void {
  const win = windowGetter?.();
  if (win && !win.isDestroyed()) {
    win.webContents.send('media:systemUpdate', snapshot);
  }
}

function isPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('-1743') || msg.toLowerCase().includes('not authorized') || msg.includes('不允许');
}

function isBlocked(appKey: string): boolean {
  const until = permissionBlockedUntil.get(appKey);
  return typeof until === 'number' && Date.now() < until;
}

function markBlocked(appKey: string): void {
  permissionBlockedUntil.set(appKey, Date.now() + 60_000);
}

async function runExec(
  file: string,
  args: string[],
  timeout = 2200,
): Promise<string> {
  const { stdout } = await execFileAsync(file, args, {
    timeout,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  return stdout;
}

async function resolveMediaControlBinary(): Promise<string | null> {
  const now = Date.now();
  if (cachedMediaControlBin !== undefined) {
    if (cachedMediaControlBin !== null || now - lastMediaControlProbeAt < 60_000) {
      return cachedMediaControlBin;
    }
  }
  lastMediaControlProbeAt = now;

  const candidates = [
    '/opt/homebrew/bin/media-control',
    '/usr/local/bin/media-control',
    'media-control',
  ];

  for (const bin of candidates) {
    try {
      await runExec(bin, ['--help'], 1200);
      cachedMediaControlBin = bin;
      return bin;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== 'ENOENT') {
        cachedMediaControlBin = bin;
        return bin;
      }
    }
  }

  cachedMediaControlBin = null;
  return null;
}

function mapBundleName(bundleId: string): string {
  const map: Record<string, string> = {
    'com.apple.Music': 'Apple Music',
    'com.spotify.client': 'Spotify',
    'com.netease.163music': '网易云音乐',
    'com.tencent.QQMusicMac': 'QQ音乐',
    'com.kugou.mac.KugouMusic': '酷狗音乐',
    'com.google.Chrome': 'Chrome',
    'com.apple.Safari': 'Safari',
    'company.thebrowser.Browser': 'Arc',
    'com.microsoft.edgemac': 'Edge',
    'org.mozilla.firefox': 'Firefox',
  };
  if (map[bundleId]) return map[bundleId];
  const tail = bundleId.split('.').pop();
  return tail || '系统媒体';
}

interface MediaControlPayload {
  title?: unknown;
  artist?: unknown;
  album?: unknown;
  playing?: unknown;
  elapsedTime?: unknown;
  duration?: unknown;
  artworkData?: unknown;
  artworkMimeType?: unknown;
  bundleIdentifier?: unknown;
  timestamp?: unknown;
}

function normalizeMediaControlPayload(
  data: MediaControlPayload,
  streamActive: boolean,
): SystemMediaSnapshot | null {
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  if (!title) return null;

  const artist = typeof data.artist === 'string' ? data.artist.trim() : '';
  const album = typeof data.album === 'string' ? data.album.trim() : '';
  const playing = Boolean(data.playing);
  const duration = typeof data.duration === 'number' && data.duration > 0 ? data.duration : 0;

  let position = typeof data.elapsedTime === 'number' && data.elapsedTime >= 0 ? data.elapsedTime : 0;
  if (playing && typeof data.timestamp === 'string') {
    const ts = Date.parse(data.timestamp);
    if (Number.isFinite(ts)) {
      const deltaSec = Math.max(0, (Date.now() - ts) / 1000);
      position += deltaSec;
    }
  }
  if (duration > 0) {
    position = Math.min(duration, Math.max(0, position));
  }

  const trackKey = `media-control::${title}::${artist}::${album}`;
  const rawArt = typeof data.artworkData === 'string' ? data.artworkData : '';
  const mime = typeof data.artworkMimeType === 'string' ? data.artworkMimeType : 'image/jpeg';
  const artworkDataUrl = rawArt
    ? downscaleAndCacheArtwork(trackKey, rawArt, mime)
    : getCachedArtwork(trackKey);

  return {
    available: true,
    source: 'media-control',
    appName: mapBundleName(typeof data.bundleIdentifier === 'string' ? data.bundleIdentifier : ''),
    title,
    artist,
    album,
    playing,
    position,
    duration,
    artworkDataUrl,
    canSeek: duration > 0,
    canControl: true,
    hasUniversalAdapter: true,
    streamActive,
  };
}

function handleStreamLine(line: string): void {
  const trimmed = line.trim();
  if (!trimmed) return;

  let envelope: { type?: string; payload?: MediaControlPayload };
  try {
    envelope = JSON.parse(trimmed) as { type?: string; payload?: MediaControlPayload };
  } catch {
    return;
  }

  if (envelope.type !== 'data' || !envelope.payload) return;

  const snapshot = normalizeMediaControlPayload(envelope.payload, true);
  if (!snapshot) {
    // Grace debounce for transient empty payloads during pause or track switch
    if (latestStreamSnapshot?.available) {
      if (!emptyClearTimer) {
        emptyClearTimer = setTimeout(() => {
          emptyClearTimer = null;
          if (watcherStopped) return;
          lastActiveSource = null;
          latestStreamSnapshot = emptySnapshot(true, undefined, true);
          latestStreamReceivedAt = Date.now();
          emitSystemMediaUpdate(latestStreamSnapshot);
        }, 1800);
      }
    } else {
      latestStreamSnapshot = emptySnapshot(true, undefined, true);
      latestStreamReceivedAt = Date.now();
    }
    return;
  }

  if (emptyClearTimer) {
    clearTimeout(emptyClearTimer);
    emptyClearTimer = null;
  }

  lastActiveSource = 'media-control';
  latestStreamSnapshot = snapshot;
  latestStreamReceivedAt = Date.now();
  emitSystemMediaUpdate(snapshot);
}

export async function startSystemMediaWatcher(
  getMainWindow: () => BrowserWindow | null,
): Promise<void> {
  windowGetter = getMainWindow;
  watcherStopped = false;

  if (process.platform !== 'darwin' || streamProc || streamRunning) {
    return;
  }

  const bin = await resolveMediaControlBinary();
  if (!bin || watcherStopped) return;

  try {
    const child = spawn(bin, ['stream', '--no-diff', '--debounce=60'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    streamProc = child;
    streamRunning = true;

    let buffer = '';
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      streamRestartCount = 0;
      buffer += chunk;
      let newlineIdx = buffer.indexOf('\n');
      while (newlineIdx !== -1) {
        const line = buffer.slice(0, newlineIdx);
        buffer = buffer.slice(newlineIdx + 1);
        handleStreamLine(line);
        newlineIdx = buffer.indexOf('\n');
      }
    });

    const handleExit = () => {
      if (streamProc === child) {
        streamProc = null;
      }
      streamRunning = false;
      if (!watcherStopped && streamRestartCount < 3) {
        streamRestartCount += 1;
        const delay = streamRestartCount * 1500;
        streamRestartTimer = setTimeout(() => {
          streamRestartTimer = null;
          if (!watcherStopped && windowGetter) {
            void startSystemMediaWatcher(windowGetter);
          }
        }, delay);
      }
    };

    child.once('close', handleExit);
    child.once('error', handleExit);
  } catch {
    streamProc = null;
    streamRunning = false;
  }
}

export function stopSystemMediaWatcher(): void {
  watcherStopped = true;
  if (streamRestartTimer) {
    clearTimeout(streamRestartTimer);
    streamRestartTimer = null;
  }
  if (emptyClearTimer) {
    clearTimeout(emptyClearTimer);
    emptyClearTimer = null;
  }
  if (streamProc) {
    try {
      streamProc.kill();
    } catch {
      // ignore kill error
    }
    streamProc = null;
  }
  streamRunning = false;
}

async function queryViaMediaControl(bin: string): Promise<SystemMediaSnapshot | null> {
  try {
    const raw = await runExec(bin, ['get'], 2200);
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'null') {
      return emptySnapshot(true);
    }
    const data = JSON.parse(trimmed) as MediaControlPayload;
    return normalizeMediaControlPayload(data, streamRunning) ?? emptySnapshot(true, undefined, streamRunning);
  } catch {
    return null;
  }
}

async function getRunningProcessCommands(): Promise<string> {
  try {
    return await runExec('ps', ['-axo', 'comm'], 1500);
  } catch {
    return '';
  }
}

async function runOsa(language: 'JavaScript' | 'AppleScript', script: string, timeout = 2000): Promise<string> {
  return runExec('osascript', ['-l', language, '-e', script], timeout);
}

async function querySpotifyJxa(): Promise<SystemMediaSnapshot | null> {
  if (isBlocked('spotify')) return null;
  const script = `
    const app = Application("Spotify");
    if (!app.running()) { JSON.stringify({ running: false }); }
    else {
      const state = app.playerState();
      const track = app.currentTrack;
      JSON.stringify({
        running: true,
        state: String(state || ""),
        position: Number(app.playerPosition() || 0),
        title: String(track.name() || ""),
        artist: String(track.artist() || ""),
        album: String(track.album() || ""),
        duration: Number(track.duration() || 0) / 1000,
        artworkUrl: String(track.artworkUrl() || "")
      });
    }
  `;
  try {
    const out = await runOsa('JavaScript', script, 2000);
    const data = JSON.parse(out.trim()) as {
      running?: boolean;
      state?: string;
      position?: number;
      title?: string;
      artist?: string;
      album?: string;
      duration?: number;
      artworkUrl?: string;
    };
    if (!data.running || !data.title?.trim()) return null;
    const duration = typeof data.duration === 'number' && data.duration > 0 ? data.duration : 0;
    const position = Math.max(0, Math.min(duration || Infinity, data.position ?? 0));
    return {
      available: true,
      source: 'spotify',
      appName: 'Spotify',
      title: data.title.trim(),
      artist: (data.artist ?? '').trim(),
      album: (data.album ?? '').trim(),
      playing: data.state === 'playing',
      position,
      duration,
      artworkDataUrl: data.artworkUrl?.trim() ? data.artworkUrl.trim() : null,
      canSeek: duration > 0,
      canControl: true,
      hasUniversalAdapter: false,
      streamActive: false,
    };
  } catch (err) {
    if (isPermissionError(err)) markBlocked('spotify');
    return null;
  }
}

async function extractAppleMusicArtwork(trackKey: string): Promise<string | null> {
  const existing = getCachedArtwork(trackKey);
  if (existing) return existing;

  const tmpFile = path.join(os.tmpdir(), 'bentodesk-music-artwork.img');
  const script = `
    tell application "Music"
      if (count of artworks of current track) > 0 then
        set rawData to raw data of artwork 1 of current track
        set outFile to POSIX file ${JSON.stringify(tmpFile)}
        set fh to open for access outFile with write permission
        set eof fh to 0
        write rawData to fh
        close access fh
        return "ok"
      end if
    end tell
    return "none"
  `;
  try {
    const res = await runOsa('AppleScript', script, 2200);
    if (res.trim() !== 'ok') {
      return null;
    }
    const buf = await fs.readFile(tmpFile);
    if (buf.length < 16) return null;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const mime = isPng ? 'image/png' : 'image/jpeg';
    const fingerprint = `apple:${buf.length}:${buf.subarray(0, 32).toString('hex')}`;
    return downscaleBufferAndCacheArtwork(trackKey, buf, fingerprint, mime);
  } catch {
    return null;
  }
}

async function queryAppleMusicJxa(): Promise<SystemMediaSnapshot | null> {
  if (isBlocked('apple-music')) return null;
  const script = `
    const app = Application("Music");
    if (!app.running()) { JSON.stringify({ running: false }); }
    else {
      const state = app.playerState();
      let info = { running: true, state: String(state || ""), title: "" };
      if (state !== "stopped") {
        try {
          const track = app.currentTrack;
          info.position = Number(app.playerPosition() || 0);
          info.title = String(track.name() || "");
          info.artist = String(track.artist() || "");
          info.album = String(track.album() || "");
          info.duration = Number(track.duration() || 0);
        } catch (e) {}
      }
      JSON.stringify(info);
    }
  `;
  try {
    const out = await runOsa('JavaScript', script, 2000);
    const data = JSON.parse(out.trim()) as {
      running?: boolean;
      state?: string;
      position?: number;
      title?: string;
      artist?: string;
      album?: string;
      duration?: number;
    };
    const title = data.title?.trim() ?? '';
    if (!data.running || !title) return null;

    const artist = (data.artist ?? '').trim();
    const album = (data.album ?? '').trim();
    const duration = typeof data.duration === 'number' && data.duration > 0 ? data.duration : 0;
    const position = Math.max(0, Math.min(duration || Infinity, data.position ?? 0));
    const trackKey = `apple-music::${title}::${artist}::${album}`;
    const cachedArt = getCachedArtwork(trackKey);

    const snapshot: SystemMediaSnapshot = {
      available: true,
      source: 'apple-music',
      appName: 'Apple Music',
      title,
      artist,
      album,
      playing: data.state === 'playing',
      position,
      duration,
      artworkDataUrl: cachedArt,
      canSeek: duration > 0,
      canControl: true,
      hasUniversalAdapter: false,
      streamActive: false,
    };

    if (!cachedArt && !pendingAppleArtKeys.has(trackKey)) {
      pendingAppleArtKeys.add(trackKey);
      void extractAppleMusicArtwork(trackKey)
        .then((artUrl) => {
          if (artUrl) {
            emitSystemMediaUpdate({ ...snapshot, artworkDataUrl: artUrl });
          }
        })
        .finally(() => {
          pendingAppleArtKeys.delete(trackKey);
        });
    }

    return snapshot;
  } catch (err) {
    if (isPermissionError(err)) markBlocked('apple-music');
    return null;
  }
}

function parseArtistTitle(rawTitle: string): { title: string; artist: string } {
  const cleaned = rawTitle
    .replace(/\s*-\s*(网易云音乐|QQ音乐|YouTube Music|YouTube|Spotify|哔哩哔哩.*|_哔哩哔哩_bilibili)\s*$/i, '')
    .trim();
  const sepIdx = cleaned.lastIndexOf(' - ');
  if (sepIdx > 0 && sepIdx < cleaned.length - 3) {
    return {
      title: cleaned.slice(0, sepIdx).trim(),
      artist: cleaned.slice(sepIdx + 3).trim(),
    };
  }
  return { title: cleaned, artist: '' };
}

async function queryDomesticDesktopApp(
  processName: 'NeteaseMusic' | 'QQMusic',
  source: 'netease' | 'qqmusic',
  appName: string,
): Promise<SystemMediaSnapshot | null> {
  if (isBlocked(source)) return null;

  const ignoreTitles = new Set([
    '网易云音乐',
    'NeteaseMusic',
    'QQ音乐',
    'QQMusic',
    '迷你模式',
    '桌面歌词',
    '',
  ]);

  const script = `
    tell application "System Events"
      if not (exists process ${JSON.stringify(processName)}) then return ""
      tell process ${JSON.stringify(processName)}
        set winTitles to {}
        try
          set winTitles to name of every window
        end try
        set playState to "unknown"
        try
          repeat with m in menu bar items of menu bar 1
            try
              set mName to name of m
              if mName contains "控制" or mName contains "播放" or mName contains "Control" then
                if exists menu item "暂停" of menu 1 of m then
                  set playState to "playing"
                else if exists menu item "播放" of menu 1 of m then
                  set playState to "paused"
                end if
              end if
            end try
          end repeat
        end try
        set AppleScript's text item delimiters to "|||"
        return playState & ":::" & (winTitles as text)
      end tell
    end tell
  `;

  try {
    const out = (await runOsa('AppleScript', script, 1800)).trim();
    if (!out) return null;
    const [playState, joinedTitles = ''] = out.split(':::');
    const titles = joinedTitles
      .split('|||')
      .map((s) => s.trim())
      .filter((s) => !ignoreTitles.has(s));

    if (titles.length === 0) return null;
    const parsed = parseArtistTitle(titles[0]);
    if (!parsed.title) return null;

    return {
      available: true,
      source,
      appName,
      title: parsed.title,
      artist: parsed.artist || appName,
      album: '',
      playing: playState !== 'paused',
      position: 0,
      duration: 0,
      artworkDataUrl: null,
      canSeek: false,
      canControl: true,
      hasUniversalAdapter: false,
      streamActive: false,
      hint: '安装 media-control 可解锁网易云 / QQ音乐 / 浏览器完整封面与进度条',
    };
  } catch (err) {
    if (isPermissionError(err)) markBlocked(source);
    return null;
  }
}

const BROWSER_MEDIA_HOSTS = [
  'music.163.com',
  'y.qq.com',
  'music.youtube.com',
  'open.spotify.com',
  'music.apple.com',
  'soundcloud.com',
  'kugou.com',
  'kuwo.cn',
  'bilibili.com',
  'youtube.com',
];

async function queryBrowserMedia(psOutput: string): Promise<SystemMediaSnapshot | null> {
  const browsers: Array<{
    key: string;
    psHint: string;
    appName: string;
    kind: 'chromium' | 'safari';
  }> = [
    { key: 'chrome', psHint: 'Google Chrome.app', appName: 'Google Chrome', kind: 'chromium' },
    { key: 'arc', psHint: 'Arc.app', appName: 'Arc', kind: 'chromium' },
    { key: 'edge', psHint: 'Microsoft Edge.app', appName: 'Microsoft Edge', kind: 'chromium' },
    { key: 'safari', psHint: 'Safari.app/Contents/MacOS/Safari', appName: 'Safari', kind: 'safari' },
  ];

  for (const browser of browsers) {
    if (!psOutput.includes(browser.psHint) || isBlocked(browser.key)) continue;

    const script =
      browser.kind === 'chromium'
        ? `
          const app = Application(${JSON.stringify(browser.appName)});
          if (!app.running() || app.windows.length === 0) { ""; }
          else {
            const tab = app.windows[0].activeTab();
            JSON.stringify({ url: String(tab.url() || ""), title: String(tab.title() || "") });
          }
        `
        : `
          const app = Application("Safari");
          if (!app.running() || app.windows.length === 0) { ""; }
          else {
            const tab = app.windows[0].currentTab();
            JSON.stringify({ url: String(tab.url() || ""), title: String(tab.name() || "") });
          }
        `;

    try {
      const out = (await runOsa('JavaScript', script, 1600)).trim();
      if (!out) continue;
      const tab = JSON.parse(out) as { url?: string; title?: string };
      const url = (tab.url ?? '').toLowerCase();
      const rawTitle = (tab.title ?? '').trim();
      if (!rawTitle || !BROWSER_MEDIA_HOSTS.some((host) => url.includes(host))) continue;

      const parsed = parseArtistTitle(rawTitle);
      if (!parsed.title) continue;

      return {
        available: true,
        source: 'browser',
        appName: browser.appName,
        title: parsed.title,
        artist: parsed.artist || browser.appName,
        album: '',
        playing: true,
        position: 0,
        duration: 0,
        artworkDataUrl: null,
        canSeek: false,
        canControl: false,
        hasUniversalAdapter: false,
        streamActive: false,
        hint: '安装 media-control 可直接控制浏览器与所有音乐 App',
      };
    } catch (err) {
      if (isPermissionError(err)) markBlocked(browser.key);
    }
  }

  return null;
}

async function getMacSystemMediaSnapshot(): Promise<SystemMediaSnapshot> {
  if (streamRunning && latestStreamSnapshot) {
    if (latestStreamSnapshot.available && latestStreamSnapshot.playing && latestStreamReceivedAt > 0) {
      const delta = Math.max(0, (Date.now() - latestStreamReceivedAt) / 1000);
      const nextPos =
        latestStreamSnapshot.duration > 0
          ? Math.min(latestStreamSnapshot.duration, latestStreamSnapshot.position + delta)
          : latestStreamSnapshot.position + delta;
      return { ...latestStreamSnapshot, position: nextPos };
    }
    return latestStreamSnapshot;
  }

  const mediaControlBin = await resolveMediaControlBinary();
  if (mediaControlBin) {
    if (!streamRunning && windowGetter && !watcherStopped) {
      void startSystemMediaWatcher(windowGetter);
    }
    const universal = await queryViaMediaControl(mediaControlBin);
    if (universal) {
      lastActiveSource = universal.available ? 'media-control' : null;
      return universal;
    }
  }

  const psOutput = await getRunningProcessCommands();

  const spotifyRunning = psOutput.includes('Spotify.app');
  const musicRunning = psOutput.includes('Music.app/Contents/MacOS/Music');

  const directResults = await Promise.all([
    spotifyRunning ? querySpotifyJxa() : Promise.resolve(null),
    musicRunning ? queryAppleMusicJxa() : Promise.resolve(null),
  ]);

  const validDirect = directResults.filter((r): r is SystemMediaSnapshot => r !== null);
  const playingDirect = validDirect.find((r) => r.playing) ?? validDirect[0];
  if (playingDirect) {
    lastActiveSource = playingDirect.source;
    return playingDirect;
  }

  if (psOutput.includes('NeteaseMusic.app')) {
    const netease = await queryDomesticDesktopApp('NeteaseMusic', 'netease', '网易云音乐');
    if (netease) {
      lastActiveSource = 'netease';
      return netease;
    }
  }

  if (psOutput.includes('QQMusic.app')) {
    const qq = await queryDomesticDesktopApp('QQMusic', 'qqmusic', 'QQ音乐');
    if (qq) {
      lastActiveSource = 'qqmusic';
      return qq;
    }
  }

  const browserMedia = await queryBrowserMedia(psOutput);
  if (browserMedia) {
    lastActiveSource = 'browser';
    return browserMedia;
  }

  lastActiveSource = null;
  return emptySnapshot(
    false,
    '运行 brew install media-control 可解锁网易云 / QQ音乐 / 浏览器封面与进度',
  );
}

async function controlMacSystemMedia(
  action: SystemMediaControlAction,
  value?: number,
): Promise<{ ok: boolean; error?: string }> {
  const mediaControlBin = await resolveMediaControlBinary();
  if (mediaControlBin) {
    try {
      if (action === 'toggle') await runExec(mediaControlBin, ['toggle-play-pause'], 1800);
      else if (action === 'play') await runExec(mediaControlBin, ['play'], 1800);
      else if (action === 'pause') await runExec(mediaControlBin, ['pause'], 1800);
      else if (action === 'next') await runExec(mediaControlBin, ['next-track'], 1800);
      else if (action === 'previous') await runExec(mediaControlBin, ['previous-track'], 1800);
      else if (action === 'seek' && typeof value === 'number') {
        await runExec(mediaControlBin, ['seek', String(Math.max(0, Math.floor(value)))], 1800);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'media-control 执行失败' };
    }
  }

  const psOutput = await getRunningProcessCommands();
  const target =
    lastActiveSource ??
    (psOutput.includes('Spotify.app')
      ? 'spotify'
      : psOutput.includes('Music.app/Contents/MacOS/Music')
        ? 'apple-music'
        : psOutput.includes('NeteaseMusic.app')
          ? 'netease'
          : psOutput.includes('QQMusic.app')
            ? 'qqmusic'
            : null);

  if (target === 'spotify' || target === 'apple-music') {
    const appName = target === 'spotify' ? 'Spotify' : 'Music';
    let method = 'playpause()';
    if (action === 'play') method = 'play()';
    else if (action === 'pause') method = 'pause()';
    else if (action === 'next') method = 'nextTrack()';
    else if (action === 'previous') method = 'previousTrack()';
    else if (action === 'seek' && typeof value === 'number') {
      method = `playerPosition = ${Math.max(0, value)}`;
    }

    try {
      await runOsa('JavaScript', `const app = Application(${JSON.stringify(appName)}); if (app.running()) app.${method};`, 1800);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '系统播放控制失败' };
    }
  }

  if (target === 'netease' || target === 'qqmusic') {
    const processName = target === 'netease' ? 'NeteaseMusic' : 'QQMusic';
    const candidates =
      action === 'next'
        ? ['下一首', '下一曲', 'Next']
        : action === 'previous'
          ? ['上一首', '上一曲', 'Previous']
          : action === 'play'
            ? ['播放', 'Play']
            : action === 'pause'
              ? ['暂停', 'Pause']
              : ['暂停', '播放', 'Play', 'Pause'];

    const script = `
      tell application "System Events"
        if not (exists process ${JSON.stringify(processName)}) then return "not_running"
        tell process ${JSON.stringify(processName)}
          repeat with m in menu bar items of menu bar 1
            try
              repeat with itemTitle in {${candidates.map((c) => JSON.stringify(c)).join(', ')}}
                if exists menu item itemTitle of menu 1 of m then
                  click menu item itemTitle of menu 1 of m
                  return "ok"
                end if
              end repeat
            end try
          end repeat
        end tell
      end tell
      return "not_found"
    `;
    try {
      const res = (await runOsa('AppleScript', script, 1800)).trim();
      if (res === 'ok') return { ok: true };
      return { ok: false, error: '当前播放器未开放快捷菜单控制，建议安装 media-control' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '控制失败' };
    }
  }

  return { ok: false, error: '未检测到可控制的本地音乐应用' };
}

function mapWindowsAppId(appId: string): string {
  const lower = appId.toLowerCase();
  if (lower.includes('spotify')) return 'Spotify';
  if (lower.includes('cloudmusic') || lower.includes('netease')) return '网易云音乐';
  if (lower.includes('qqmusic')) return 'QQ音乐';
  if (lower.includes('applemusic')) return 'Apple Music';
  if (lower.includes('chrome')) return 'Chrome';
  if (lower.includes('msedge')) return 'Edge';
  if (lower.includes('firefox')) return 'Firefox';
  return appId.split('!').pop()?.replace(/\.exe$/i, '') || '系统媒体';
}

async function getWindowsSystemMediaSnapshot(): Promise<SystemMediaSnapshot> {
  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$session = $mgr.GetCurrentSession()
if ($null -eq $session) {
  @{ available = $false } | ConvertTo-Json -Compress
  exit 0
}
$props = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
$playback = $session.GetPlaybackInfo()
$timeline = $session.GetTimelineProperties()
$artDataUrl = $null
if ($null -ne $props.Thumbnail) {
  try {
    $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
    $len = [uint32]$stream.Size
    Await ($reader.LoadAsync($len)) ([uint32]) | Out-Null
    $bytes = New-Object byte[] $len
    $reader.ReadBytes($bytes)
    $mime = if ($stream.ContentType) { $stream.ContentType } else { 'image/jpeg' }
    $artDataUrl = "data:$mime;base64," + [Convert]::ToBase64String($bytes)
  } catch {}
}
@{
  available = [bool]$props.Title
  appId = $session.SourceAppUserModelId
  title = $props.Title
  artist = $props.Artist
  album = $props.AlbumTitle
  playing = ($playback.PlaybackStatus -eq 'Playing')
  position = [math]::Max(0, $timeline.Position.TotalSeconds)
  duration = [math]::Max(0, $timeline.EndTime.TotalSeconds)
  artworkDataUrl = $artDataUrl
} | ConvertTo-Json -Compress
`;

  try {
    const out = await runExec(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      2800,
    );
    const data = JSON.parse(out.trim()) as {
      available?: boolean;
      appId?: string;
      title?: string;
      artist?: string;
      album?: string;
      playing?: boolean;
      position?: number;
      duration?: number;
      artworkDataUrl?: string | null;
    };
    if (!data.available || !data.title) {
      return emptySnapshot(true);
    }
    const title = data.title.trim();
    const artist = (data.artist ?? '').trim();
    const album = (data.album ?? '').trim();
    const duration = typeof data.duration === 'number' && data.duration > 0 ? data.duration : 0;
    const position = Math.max(0, Math.min(duration || Infinity, data.position ?? 0));
    const trackKey = `windows-smtc::${title}::${artist}::${album}`;

    let artworkDataUrl: string | null = getCachedArtwork(trackKey);
    if (data.artworkDataUrl && data.artworkDataUrl.startsWith('data:')) {
      const commaIdx = data.artworkDataUrl.indexOf(',');
      if (commaIdx > 0) {
        const meta = data.artworkDataUrl.slice(5, commaIdx);
        const mime = meta.split(';')[0] || 'image/jpeg';
        const rawBase64 = data.artworkDataUrl.slice(commaIdx + 1);
        artworkDataUrl = downscaleAndCacheArtwork(trackKey, rawBase64, mime);
      }
    }

    lastActiveSource = 'windows-smtc';
    return {
      available: true,
      source: 'windows-smtc',
      appName: mapWindowsAppId(data.appId ?? ''),
      title,
      artist,
      album,
      playing: Boolean(data.playing),
      position,
      duration,
      artworkDataUrl,
      canSeek: duration > 0,
      canControl: true,
      hasUniversalAdapter: true,
      streamActive: false,
    };
  } catch {
    return emptySnapshot(true);
  }
}

async function controlWindowsSystemMedia(
  action: SystemMediaControlAction,
  value?: number,
): Promise<{ ok: boolean; error?: string }> {
  let callExpr = '$session.TryTogglePlayPauseAsync()';
  if (action === 'play') callExpr = '$session.TryPlayAsync()';
  else if (action === 'pause') callExpr = '$session.TryPauseAsync()';
  else if (action === 'next') callExpr = '$session.TrySkipNextAsync()';
  else if (action === 'previous') callExpr = '$session.TrySkipPreviousAsync()';
  else if (action === 'seek' && typeof value === 'number') {
    const ticks = Math.max(0, Math.round(value * 10_000_000));
    callExpr = `$session.TryChangePlaybackPositionAsync(${ticks})`;
  }

  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$session = $mgr.GetCurrentSession()
if ($null -eq $session) { exit 1 }
Await (${callExpr}) ([bool]) | Out-Null
`;

  try {
    await runExec(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      2200,
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'SMTC 控制失败' };
  }
}

export async function getSystemMediaSnapshot(): Promise<SystemMediaSnapshot> {
  if (process.platform === 'darwin') {
    return getMacSystemMediaSnapshot();
  }
  if (process.platform === 'win32') {
    return getWindowsSystemMediaSnapshot();
  }
  return emptySnapshot(false);
}

export async function controlSystemMedia(
  action: SystemMediaControlAction,
  value?: number,
): Promise<{ ok: boolean; error?: string }> {
  if (process.platform === 'darwin') {
    return controlMacSystemMedia(action, value);
  }
  if (process.platform === 'win32') {
    return controlWindowsSystemMedia(action, value);
  }
  return { ok: false, error: '当前系统不支持全局媒体接管' };
}
