import type { PlatformType, ShortcutItem } from '@bentodesk/shared';

export type NativeGlassEngine =
  | 'macos-liquid-glass'
  | 'macos-vibrancy'
  | 'windows-acrylic'
  | 'none';

export interface ClientPlatform {
  os: 'darwin' | 'win32' | 'linux';
  isMac: boolean;
  isWindows: boolean;
  modKey: string;
  appVersion: string;
  nativeGlass: {
    supported: boolean;
    engine: NativeGlassEngine;
  };
}

export async function detectClientPlatform(): Promise<ClientPlatform> {
  if (window.workbench) {
    const info = await window.workbench.getPlatformInfo();
    const os = info.platform === 'darwin' ? 'darwin' : info.platform === 'win32' ? 'win32' : 'linux';
    return {
      os,
      isMac: info.isMac,
      isWindows: info.isWindows,
      modKey: info.isMac ? '⌘' : 'Ctrl',
      appVersion: info.appVersion,
      nativeGlass: info.nativeGlass ?? { supported: false, engine: 'none' },
    };
  }

  const ua = navigator.userAgent.toLowerCase();
  const isMac = ua.includes('mac');
  const isWindows = ua.includes('win');
  return {
    os: isMac ? 'darwin' : isWindows ? 'win32' : 'linux',
    isMac,
    isWindows,
    modKey: isMac ? '⌘' : 'Ctrl',
    appVersion: '0.1.0-web',
    nativeGlass: { supported: false, engine: 'none' },
  };
}

export function isShortcutCompatible(shortcutPlatform: PlatformType, currentOs: ClientPlatform['os']): boolean {
  if (shortcutPlatform === 'all') return true;
  return shortcutPlatform === currentOs;
}

export async function executeShortcut(
  shortcut: ShortcutItem,
): Promise<{ ok: boolean; output?: string; error?: string }> {
  if (shortcut.type === 'url') {
    if (window.workbench) {
      return window.workbench.openExternal(shortcut.target);
    }
    window.open(shortcut.target, '_blank', 'noopener,noreferrer');
    return { ok: true };
  }

  if (!window.workbench) {
    return { ok: false, error: '当前在纯浏览器模式下运行，无法执行本地应用或 Shell 命令' };
  }

  if (shortcut.type === 'app') {
    return window.workbench.openPath(shortcut.target);
  }

  const result = await window.workbench.runCommand(shortcut.target, shortcut.args);
  const combined = [result.stdout.trim(), result.stderr.trim()].filter(Boolean).join('\n');
  return {
    ok: result.ok,
    output: combined || `退出码 ${result.exitCode}`,
    error: result.ok ? undefined : result.stderr || `命令退出码 ${result.exitCode}`,
  };
}

export async function notifyNative(title: string, body: string): Promise<void> {
  if (window.workbench) {
    await window.workbench.showNotification(title, body);
    return;
  }
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}
