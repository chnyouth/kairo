import { join } from 'node:path';
import { app, BrowserWindow, globalShortcut, shell } from 'electron';
import { reapplyWindowAppearance, registerIpcHandlers } from './ipc';
import { startSystemMediaWatcher, stopSystemMediaWatcher } from './media';
import { getCrossPlatformWindowOptions } from './platform';

let mainWindow: BrowserWindow | null = null;

function createMainWindow(): void {
  const windowOptions = getCrossPlatformWindowOptions();

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: windowOptions.backgroundColor ?? '#f3f3f4',
    ...windowOptions,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.platform === 'darwin') {
    mainWindow.setWindowButtonVisibility(true);
  }

  mainWindow.webContents.on('did-finish-load', () => {
    reapplyWindowAppearance(mainWindow);
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

function toggleFocusWindow(): void {
  if (!mainWindow) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.kairo.app');
  }

  registerIpcHandlers(() => mainWindow);
  createMainWindow();
  void startSystemMediaWatcher(() => mainWindow);

  globalShortcut.register('CommandOrControl+Shift+Space', () => {
    toggleFocusWindow();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    } else {
      mainWindow?.show();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  stopSystemMediaWatcher();
  globalShortcut.unregisterAll();
});
