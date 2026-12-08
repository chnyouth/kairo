import { exec } from 'node:child_process';
import { homedir, release } from 'node:os';
import { join } from 'node:path';
import {
  app,
  type BrowserWindow,
  type BrowserWindowConstructorOptions,
  nativeTheme,
  shell,
} from 'electron';
import {
  attachMacLiquidGlass,
  detachMacLiquidGlass,
  isMacLiquidGlassSupported,
} from './nativeGlass';

export type NativeGlassEngine =
  | 'macos-liquid-glass'
  | 'macos-vibrancy'
  | 'windows-acrylic'
  | 'none';

export interface NativeGlassInfo {
  supported: boolean;
  engine: NativeGlassEngine;
}

export interface PlatformInfo {
  platform: NodeJS.Platform;
  arch: string;
  isMac: boolean;
  isWindows: boolean;
  appVersion: string;
  nativeGlass: NativeGlassInfo;
}

export interface CommandRunResult {
  ok: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
}

const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const MAX_OUTPUT_CHARS = 8000;

export function isWindows11NativeGlassSupported(): boolean {
  if (process.platform !== 'win32') return false;
  const [majorStr, , buildStr] = release().split('.');
  const major = Number.parseInt(majorStr ?? '0', 10);
  const build = Number.parseInt(buildStr ?? '0', 10);
  if (!Number.isFinite(major) || !Number.isFinite(build)) return false;
  return major > 10 || (major === 10 && build >= 22621);
}

export function getNativeGlassInfo(): NativeGlassInfo {
  if (process.platform === 'darwin') {
    return isMacLiquidGlassSupported()
      ? { supported: true, engine: 'macos-liquid-glass' }
      : { supported: true, engine: 'macos-vibrancy' };
  }
  if (process.platform === 'win32' && isWindows11NativeGlassSupported()) {
    return { supported: true, engine: 'windows-acrylic' };
  }
  return { supported: false, engine: 'none' };
}

export function getPlatformInfo(): PlatformInfo {
  return {
    platform: process.platform,
    arch: process.arch,
    isMac: process.platform === 'darwin',
    isWindows: process.platform === 'win32',
    appVersion: app.getVersion(),
    nativeGlass: getNativeGlassInfo(),
  };
}

/** Build cross-platform frameless/inset BrowserWindow options for macOS and Windows. */
export function getCrossPlatformWindowOptions(): Partial<BrowserWindowConstructorOptions> {
  if (process.platform === 'darwin') {
    if (isMacLiquidGlassSupported()) {
      return {
        backgroundColor: '#00000000',
        transparent: true,
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 16, y: 15 },
      };
    }
    return {
      backgroundColor: '#00000000',
      vibrancy: 'under-window',
      visualEffectState: 'active',
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 16, y: 15 },
    };
  }

  if (process.platform === 'win32') {
    const supportsGlass = isWindows11NativeGlassSupported();
    return {
      backgroundColor: supportsGlass ? '#00000000' : '#f3f3f4',
      ...(supportsGlass ? { backgroundMaterial: 'acrylic' as const } : {}),
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: supportsGlass ? '#00000000' : '#f3f3f4',
        symbolColor: '#141414',
        height: 46,
      },
    };
  }

  return {
    backgroundColor: '#f3f3f4',
    titleBarStyle: 'hidden',
  };
}

export function applyWindowAppearance(
  win: BrowserWindow | null,
  options: { theme: 'dark' | 'light'; nativeGlass: boolean },
): void {
  nativeTheme.themeSource = options.theme;
  if (!win || win.isDestroyed()) return;

  const solidBg = options.theme === 'dark' ? '#111113' : '#f3f3f4';
  const symbolColor = options.theme === 'dark' ? '#f5f5f7' : '#141414';

  if (process.platform === 'darwin') {
    if (isMacLiquidGlassSupported()) {
      win.setWindowButtonVisibility(true);
      if (options.nativeGlass) {
        if (!win.webContents.isLoadingMainFrame()) {
          const attached = attachMacLiquidGlass(win, { cornerRadius: 16, opaque: false });
          if (!attached) {
            win.setBackgroundColor('#00000000');
            win.setVibrancy('under-window');
          }
        }
      } else {
        detachMacLiquidGlass(win);
        win.setVibrancy(null);
        win.setBackgroundColor(solidBg);
      }
      return;
    }

    if (options.nativeGlass) {
      win.setBackgroundColor('#00000000');
      win.setVibrancy('under-window');
    } else {
      win.setVibrancy(null);
      win.setBackgroundColor(solidBg);
    }
    return;
  }

  if (process.platform === 'win32') {
    const supportsGlass = isWindows11NativeGlassSupported();
    const useGlass = options.nativeGlass && supportsGlass;
    try {
      if (useGlass) {
        win.setBackgroundColor('#00000000');
        win.setBackgroundMaterial('acrylic');
      } else {
        if (supportsGlass) {
          win.setBackgroundMaterial('none');
        }
        win.setBackgroundColor(solidBg);
      }
    } catch {
      win.setBackgroundColor(solidBg);
    }
    win.setTitleBarOverlay({
      color: useGlass ? '#00000000' : solidBg,
      symbolColor,
      height: 46,
    });
    return;
  }

  win.setBackgroundColor(solidBg);
}

export async function openExternalUrl(rawUrl: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const parsed = new URL(rawUrl);
    if (!ALLOWED_URL_PROTOCOLS.has(parsed.protocol)) {
      return { ok: false, error: `不支持的协议: ${parsed.protocol}` };
    }
    await shell.openExternal(parsed.toString());
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '无效的 URL' };
  }
}

export async function openLocalPath(rawTarget: string): Promise<{ ok: boolean; error?: string }> {
  const expanded = rawTarget.startsWith('~/')
    ? join(homedir(), rawTarget.slice(2))
    : rawTarget === '~'
      ? homedir()
      : rawTarget;

  const result = await shell.openPath(expanded);
  if (result) {
    return { ok: false, error: result };
  }
  return { ok: true };
}

function truncateOutput(text: string): string {
  if (text.length <= MAX_OUTPUT_CHARS) return text;
  return `${text.slice(0, MAX_OUTPUT_CHARS)}\n... [输出已截断]`;
}

export function runShellCommand(command: string, args: string[] = []): Promise<CommandRunResult> {
  const fullCommand = args.length > 0 ? `${command} ${args.join(' ')}` : command;
  const shellBin =
    process.platform === 'win32'
      ? process.env.ComSpec || 'cmd.exe'
      : process.env.SHELL || '/bin/zsh';

  return new Promise((resolve) => {
    exec(
      fullCommand,
      {
        shell: shellBin,
        cwd: homedir(),
        timeout: 15000,
        maxBuffer: 1024 * 512,
      },
      (error, stdout, stderr) => {
        if (error) {
          resolve({
            ok: false,
            exitCode: typeof error.code === 'number' ? error.code : 1,
            stdout: truncateOutput(stdout ?? ''),
            stderr: truncateOutput(stderr || error.message),
          });
          return;
        }
        resolve({
          ok: true,
          exitCode: 0,
          stdout: truncateOutput(stdout ?? ''),
          stderr: truncateOutput(stderr ?? ''),
        });
      },
    );
  });
}
