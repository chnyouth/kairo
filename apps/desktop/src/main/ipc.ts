import { type BrowserWindow, ipcMain, Notification } from 'electron';
import {
  controlSystemMedia,
  getSystemMediaSnapshot,
  type SystemMediaControlAction,
} from './media';
import {
  applyWindowAppearance,
  getPlatformInfo,
  openExternalUrl,
  openLocalPath,
  runShellCommand,
} from './platform';

let lastTheme: 'dark' | 'light' = 'light';
let lastNativeGlass = false;

export function reapplyWindowAppearance(win: BrowserWindow | null): void {
  applyWindowAppearance(win, {
    theme: lastTheme,
    nativeGlass: lastNativeGlass,
  });
}

export function registerIpcHandlers(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle('platform:info', () => getPlatformInfo());

  ipcMain.handle('shell:openExternal', (_event, url: string) => openExternalUrl(url));

  ipcMain.handle('shell:openPath', (_event, target: string) => openLocalPath(target));

  ipcMain.handle('shell:runCommand', (_event, command: string, args?: string[]) =>
    runShellCommand(command, args),
  );

  ipcMain.handle('notify:show', (_event, title: string, body: string) => {
    if (Notification.isSupported()) {
      new Notification({ title, body }).show();
    }
    return { ok: true };
  });

  ipcMain.handle('window:setTitleBarTheme', (_event, theme: 'dark' | 'light') => {
    lastTheme = theme;
    applyWindowAppearance(getMainWindow(), {
      theme: lastTheme,
      nativeGlass: lastNativeGlass,
    });
  });

  ipcMain.handle(
    'window:setAppearance',
    (_event, payload: { theme: 'dark' | 'light'; nativeGlass: boolean }) => {
      lastTheme = payload.theme;
      lastNativeGlass = Boolean(payload.nativeGlass);
      applyWindowAppearance(getMainWindow(), {
        theme: lastTheme,
        nativeGlass: lastNativeGlass,
      });
    },
  );

  ipcMain.handle('media:getSystemNowPlaying', () => getSystemMediaSnapshot());

  ipcMain.handle(
    'media:controlSystem',
    (_event, action: SystemMediaControlAction, value?: number) => controlSystemMedia(action, value),
  );
}
