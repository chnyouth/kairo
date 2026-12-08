import { Database, HardDrive, Loader2, Lock, Server, Sparkles } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import type { ClientPlatform } from '../../lib/platform';
import { useAuthStore } from '../../stores/authStore';
import { BackgroundLayer } from '../layout/BackgroundLayer';

interface AuthGateProps {
  platform: ClientPlatform;
}

export function AuthGate({ platform }: AuthGateProps) {
  const {
    serverUrl,
    status,
    serverOnline,
    dbDriver,
    error,
    setServerUrl,
    checkConnection,
    setupAccount,
    loginAccount,
    clearError,
  } = useAuthStore();

  const [urlInput, setUrlInput] = useState(serverUrl);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const isSetupMode = status ? !status.initialized : false;
  const canRegister = status?.allowRegistration ?? false;
  const activeTab = isSetupMode ? 'setup' : mode;

  const handleTestConnection = async () => {
    setTestingConn(true);
    setLocalError(null);
    clearError();
    setServerUrl(urlInput);
    await checkConnection(urlInput);
    setTestingConn(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();
    setSubmitting(true);

    try {
      if (urlInput.trim() !== serverUrl) {
        setServerUrl(urlInput);
      }
      if (activeTab === 'setup' || activeTab === 'register') {
        await setupAccount({ email, name: name || email.split('@')[0], password });
      } else {
        await loginAccount({ email, password });
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex h-screen w-screen flex-col bg-transparent text-[var(--text-primary)]">
      <BackgroundLayer />
      <div
        className={`app-drag relative z-10 flex h-12 shrink-0 items-center justify-between px-4 ${
          platform.isMac ? 'pl-20' : ''
        } ${platform.isWindows ? 'pr-36' : ''}`}
      >
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Kairo 个人工作台</span>
        </div>
        <span className="liquid-pill rounded-full px-2.5 py-0.5 text-[11px] text-[var(--text-muted)]">
          {platform.isMac ? 'macOS' : platform.isWindows ? 'Windows' : 'Desktop'} · v{platform.appVersion}
        </span>
      </div>

      <div className="relative z-10 flex flex-1 items-center justify-center p-6">
        <div className="liquid-modal w-full max-w-md p-6">
          <div className="mb-5">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-semibold tracking-tight">
                {isSetupMode ? '初始化你的 Kairo 工作台' : '连接并登录工作台'}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  serverOnline
                    ? 'bg-[var(--status-success-bg)] text-[var(--status-success)]'
                    : 'bg-[var(--status-danger-bg)] text-[var(--status-danger)]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    serverOnline ? 'bg-[var(--status-success)]' : 'bg-[var(--status-danger)]'
                  }`}
                />
                {serverOnline ? `已连接 (${dbDriver ?? 'ok'})` : '未连接'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isSetupMode
                ? '检测到全新服务端实例，请创建管理员个人账号并自动初始化工作台数据。'
                : '登录自托管 Docker 后端账号以同步跨端工作台数据，或直接进入本地版。'}
            </p>
          </div>

          <div className="liquid-subcard mb-4 p-3">
            <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
              <Server className="h-3.5 w-3.5 text-[var(--accent)]" />
              后端服务地址（Docker / 本地服务）
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="http://localhost:3100"
                className="liquid-input flex-1 rounded-xl px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testingConn}
                className="liquid-pill inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                {testingConn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
                检测
              </button>
            </div>
          </div>

          {!isSetupMode && canRegister && (
            <div className="liquid-segmented mb-4 grid grid-cols-2 gap-1 text-xs">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`rounded-full py-1.5 font-medium transition ${
                  mode === 'login' ? 'liquid-pill text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                登录
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`rounded-full py-1.5 font-medium transition ${
                  mode === 'register' ? 'liquid-pill text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                注册新账号
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {(activeTab === 'setup' || activeTab === 'register') && (
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">显示名称</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：Lemon"
                  className="liquid-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">邮箱</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="liquid-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">密码</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 6 位字符"
                className="liquid-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>

            {(localError || error) && (
              <div className="rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
                {localError || error}
              </div>
            )}

            <button
              type="submit"
              disabled={!serverOnline || submitting}
              className="liquid-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
              {isSetupMode
                ? '创建个人账号并进入工作台'
                : activeTab === 'register'
                  ? '注册并进入'
                  : '登录工作台'}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <span className="h-px flex-1 bg-[var(--divider)]" />
            <span>或</span>
            <span className="h-px flex-1 bg-[var(--divider)]" />
          </div>

          <button
            type="button"
            onClick={() => useAuthStore.getState().enterLocalMode()}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <HardDrive className="h-4 w-4 text-[var(--accent)]" />
            直接进入本地版（免登录）
          </button>

          <p className="mt-2.5 text-center text-[11px] leading-relaxed text-[var(--text-muted)]">
            数据仅保存在当前设备本地，无需部署后端，之后可在「设置」中随时切换云端同步或导出备份。
          </p>
        </div>
      </div>
    </div>
  );
}
