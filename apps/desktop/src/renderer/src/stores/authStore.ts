import type { AuthStatusResponse, UserProfile } from '@bentodesk/shared';
import { create } from 'zustand';
import { api, ApiError, type AppMode, configureApiClient } from '../lib/api';

const STORAGE_SERVER_URL = 'bentodesk.serverUrl';
const STORAGE_TOKEN = 'bentodesk.token';
const STORAGE_MODE = 'bentodesk.mode';

export const LOCAL_USER_PROFILE: UserProfile = {
  id: 'local-user',
  email: 'local@kairo.app',
  name: '本地离线用户',
  createdAt: new Date(0).toISOString(),
};

function readInitialMode(): AppMode {
  return localStorage.getItem(STORAGE_MODE) === 'local' ? 'local' : 'remote';
}

function readInitialServerUrl(): string {
  return localStorage.getItem(STORAGE_SERVER_URL) || 'http://localhost:3100';
}

function readInitialToken(): string | null {
  return localStorage.getItem(STORAGE_TOKEN);
}

configureApiClient({
  mode: readInitialMode(),
  baseUrl: readInitialServerUrl(),
  token: readInitialToken(),
});

interface AuthState {
  mode: AppMode;
  serverUrl: string;
  token: string | null;
  user: UserProfile | null;
  status: AuthStatusResponse | null;
  serverOnline: boolean;
  dbDriver: string | null;
  checking: boolean;
  error: string | null;
  setServerUrl: (url: string) => void;
  checkConnection: (overrideUrl?: string) => Promise<boolean>;
  bootstrapAuth: () => Promise<void>;
  enterLocalMode: () => void;
  setupAccount: (payload: { email: string; name: string; password: string }) => Promise<void>;
  loginAccount: (payload: { email: string; password: string }) => Promise<void>;
  logout: () => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  mode: readInitialMode(),
  serverUrl: readInitialServerUrl(),
  token: readInitialToken(),
  user: null,
  status: null,
  serverOnline: false,
  dbDriver: null,
  checking: true,
  error: null,

  setServerUrl: (url) => {
    const clean = url.trim().replace(/\/+$/, '');
    localStorage.setItem(STORAGE_SERVER_URL, clean);
    configureApiClient({ baseUrl: clean });
    set({ serverUrl: clean });
  },

  checkConnection: async (overrideUrl) => {
    const targetUrl = (overrideUrl ?? get().serverUrl).trim().replace(/\/+$/, '');
    try {
      const health = await api.health(targetUrl);
      if (overrideUrl) {
        get().setServerUrl(targetUrl);
      }
      configureApiClient({ baseUrl: targetUrl });
      const status = await api.authStatus();
      set({
        serverOnline: health.ok,
        dbDriver: health.db,
        status,
        error: null,
      });
      return true;
    } catch (error) {
      set({
        serverOnline: false,
        dbDriver: null,
        error: error instanceof Error ? error.message : '无法连接到服务端',
      });
      return false;
    }
  },

  enterLocalMode: () => {
    localStorage.setItem(STORAGE_MODE, 'local');
    localStorage.removeItem(STORAGE_TOKEN);
    configureApiClient({ mode: 'local', token: null });
    set({
      mode: 'local',
      token: null,
      user: LOCAL_USER_PROFILE,
      checking: false,
      error: null,
    });
  },

  bootstrapAuth: async () => {
    if (readInitialMode() === 'local') {
      configureApiClient({ mode: 'local', token: null });
      set({
        mode: 'local',
        token: null,
        user: LOCAL_USER_PROFILE,
        checking: false,
        error: null,
      });
      return;
    }

    configureApiClient({ mode: 'remote' });
    set({ mode: 'remote', checking: true, error: null });
    const online = await get().checkConnection();
    if (!online) {
      set({ checking: false });
      return;
    }

    const token = get().token;
    if (!token) {
      set({ checking: false, user: null });
      return;
    }

    try {
      const user = await api.me();
      set({ user, checking: false });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        localStorage.removeItem(STORAGE_TOKEN);
        configureApiClient({ token: null });
        set({ token: null, user: null, checking: false });
      } else {
        set({
          checking: false,
          error: error instanceof Error ? error.message : '验证登录状态失败',
        });
      }
    }
  },

  setupAccount: async (payload) => {
    set({ error: null });
    configureApiClient({ mode: 'remote' });
    const res = await api.setup(payload);
    localStorage.setItem(STORAGE_MODE, 'remote');
    localStorage.setItem(STORAGE_TOKEN, res.token);
    configureApiClient({ mode: 'remote', token: res.token });
    set({
      mode: 'remote',
      token: res.token,
      user: res.user,
      status: { initialized: true, allowRegistration: get().status?.allowRegistration ?? false },
    });
  },

  loginAccount: async (payload) => {
    set({ error: null });
    configureApiClient({ mode: 'remote' });
    const res = await api.login(payload);
    localStorage.setItem(STORAGE_MODE, 'remote');
    localStorage.setItem(STORAGE_TOKEN, res.token);
    configureApiClient({ mode: 'remote', token: res.token });
    set({ mode: 'remote', token: res.token, user: res.user });
  },

  logout: () => {
    localStorage.removeItem(STORAGE_TOKEN);
    localStorage.removeItem(STORAGE_MODE);
    configureApiClient({ mode: 'remote', token: null });
    set({ mode: 'remote', token: null, user: null });
  },

  clearError: () => set({ error: null }),
}));
