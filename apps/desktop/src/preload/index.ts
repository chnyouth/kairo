import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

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

export type NativeGlassEngine =
  | 'macos-liquid-glass'
  | 'macos-vibrancy'
  | 'windows-acrylic'
  | 'none';

export interface NativeGlassInfo {
  supported: boolean;
  engine: NativeGlassEngine;
}

export interface WorkbenchBridge {
  getPlatformInfo: () => Promise<{
    platform: NodeJS.Platform;
    arch: string;
    isMac: boolean;
    isWindows: boolean;
    appVersion: string;
    nativeGlass: NativeGlassInfo;
  }>;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  openPath: (target: string) => Promise<{ ok: boolean; error?: string }>;
  runCommand: (
    command: string,
    args?: string[],
  ) => Promise<{ ok: boolean; exitCode: number; stdout: string; stderr: string }>;
  showNotification: (title: string, body: string) => Promise<{ ok: boolean }>;
  setTitleBarTheme: (theme: 'dark' | 'light') => Promise<void>;
  setWindowAppearance: (options: {
    theme: 'dark' | 'light';
    nativeGlass: boolean;
  }) => Promise<void>;
  getSystemNowPlaying: () => Promise<SystemMediaSnapshot>;
  controlSystemMedia: (
    action: SystemMediaControlAction,
    value?: number,
  ) => Promise<{ ok: boolean; error?: string }>;
  onSystemMediaUpdate: (callback: (snapshot: SystemMediaSnapshot) => void) => () => void;
}

const api: WorkbenchBridge = {
  getPlatformInfo: () => ipcRenderer.invoke('platform:info'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  openPath: (target) => ipcRenderer.invoke('shell:openPath', target),
  runCommand: (command, args) => ipcRenderer.invoke('shell:runCommand', command, args),
  showNotification: (title, body) => ipcRenderer.invoke('notify:show', title, body),
  setTitleBarTheme: (theme) => ipcRenderer.invoke('window:setTitleBarTheme', theme),
  setWindowAppearance: (options) => ipcRenderer.invoke('window:setAppearance', options),
  getSystemNowPlaying: () => ipcRenderer.invoke('media:getSystemNowPlaying'),
  controlSystemMedia: (action, value) => ipcRenderer.invoke('media:controlSystem', action, value),
  onSystemMediaUpdate: (callback) => {
    const handler = (_event: IpcRendererEvent, snapshot: SystemMediaSnapshot) => {
      callback(snapshot);
    };
    ipcRenderer.on('media:systemUpdate', handler);
    return () => {
      ipcRenderer.removeListener('media:systemUpdate', handler);
    };
  },
};

contextBridge.exposeInMainWorld('workbench', api);
