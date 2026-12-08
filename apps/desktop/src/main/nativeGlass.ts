import type { BrowserWindow } from 'electron';
import type { GlassOptions } from 'electron-liquid-glass';

type LiquidGlassModule = typeof import('electron-liquid-glass').default;

let cachedAddon: LiquidGlassModule | null | undefined;
let lastAttachedMode: 'glass' | 'opaque' | null = null;
let attachedWindowId: number | null = null;

function loadLiquidGlass(): LiquidGlassModule | null {
  if (process.platform !== 'darwin') return null;
  if (cachedAddon !== undefined) return cachedAddon;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('electron-liquid-glass') as
      | LiquidGlassModule
      | { default?: LiquidGlassModule };
    const resolved =
      mod && typeof mod === 'object' && 'default' in mod && mod.default ? mod.default : mod;
    if (resolved && typeof (resolved as LiquidGlassModule).addView === 'function') {
      cachedAddon = resolved as LiquidGlassModule;
      return cachedAddon;
    }
    cachedAddon = null;
    return null;
  } catch {
    cachedAddon = null;
    return null;
  }
}

export function isMacLiquidGlassSupported(): boolean {
  const addon = loadLiquidGlass();
  if (!addon) return false;
  try {
    return typeof addon.isGlassSupported === 'function' ? addon.isGlassSupported() : true;
  } catch {
    return false;
  }
}

export function attachMacLiquidGlass(
  win: BrowserWindow,
  options: GlassOptions = {},
): boolean {
  if (!win || win.isDestroyed()) return false;
  const addon = loadLiquidGlass();
  if (!addon || !isMacLiquidGlassSupported()) return false;

  const targetMode: 'glass' | 'opaque' = options.opaque ? 'opaque' : 'glass';
  if (attachedWindowId === win.id && lastAttachedMode === targetMode) {
    return true;
  }

  try {
    win.setVibrancy(null);
    if (!options.opaque) {
      win.setBackgroundColor('#00000000');
    }

    const viewId = addon.addView(win.getNativeWindowHandle(), {
      cornerRadius: 16,
      opaque: false,
      ...options,
    });

    if (viewId < 0) {
      return false;
    }

    if (attachedWindowId !== win.id) {
      attachedWindowId = win.id;
      win.once('closed', () => {
        attachedWindowId = null;
        lastAttachedMode = null;
      });
    }
    lastAttachedMode = targetMode;
    return true;
  } catch {
    return false;
  }
}

export function detachMacLiquidGlass(win: BrowserWindow | null): void {
  if (!win || win.isDestroyed()) {
    attachedWindowId = null;
    lastAttachedMode = null;
    return;
  }
  if (attachedWindowId !== win.id || lastAttachedMode !== 'glass') {
    return;
  }
  // electron-liquid-glass@1.1.1 replaces any prior glass view per window when addView is called;
  // switching to opaque: true places an opaque backing view behind glass so desktop no longer bleeds through.
  attachMacLiquidGlass(win, { cornerRadius: 0, opaque: true });
}
