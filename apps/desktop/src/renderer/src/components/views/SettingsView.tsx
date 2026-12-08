import {
  BACKGROUND_PRESETS,
  WIDGET_CATALOG,
  type WidgetPlacement,
} from '@bentodesk/shared';
import {
  Bot,
  Check,
  Download,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  LogIn,
  LogOut,
  Moon,
  Palette,
  RotateCcw,
  Server,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { GlassTabs } from '@/components/liquid-glass';
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { exportLocalDataJson, importLocalDataJson } from '../../lib/localStore';
import type { ClientPlatform } from '../../lib/platform';
import { useAuthStore } from '../../stores/authStore';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { WIDGET_PLACEMENT_LABELS } from '../../widgets/registry';

interface SettingsViewProps {
  platform: ClientPlatform;
}

type SettingsTab = 'appearance' | 'widgets' | 'ai' | 'account';
type BgTab = 'transparent' | 'preset' | 'image';

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string; icon: ReactNode }> = [
  { id: 'appearance', label: '外观与壁纸', icon: <Palette className="h-3.5 w-3.5" /> },
  { id: 'widgets', label: '桌面小组件', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  { id: 'ai', label: 'AI 助手', icon: <Bot className="h-3.5 w-3.5" /> },
  { id: 'account', label: '账号与同步', icon: <Server className="h-3.5 w-3.5" /> },
];

const AI_PRESETS = [
  {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    name: 'Ollama (本地)',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
  },
];

const BG_MODE_TABS: Array<{ id: BgTab; label: string }> = [
  { id: 'transparent', label: '原生玻璃' },
  { id: 'preset', label: '预设主题' },
  { id: 'image', label: '自定义图片' },
];

const WIDGET_GROUPS: WidgetPlacement[] = ['overview', 'shelf', 'floating'];

async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法解析所选图片文件'));
      el.src = objectUrl;
    });

    const maxDim = 1920;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('画布上下文不可用');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function SettingsView({ platform }: SettingsViewProps) {
  const { mode, user, serverUrl, dbDriver, enterLocalMode, logout } = useAuthStore();
  const {
    theme,
    setTheme,
    background,
    setBackground,
    resetBackground,
    hiddenWidgets,
    toggleWidgetVisibility,
    resetDefaultLayout,
    aiConfig,
    saveAiConfig,
    loadAll,
    resetStore,
  } = useWorkbenchStore();

  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');

  const [baseUrl, setBaseUrl] = useState(aiConfig?.baseUrl ?? 'https://api.openai.com/v1');
  const [model, setModel] = useState(aiConfig?.model ?? 'gpt-4o-mini');
  const [apiKey, setApiKey] = useState('');
  const [systemPrompt, setSystemPrompt] = useState(
    aiConfig?.systemPrompt ??
      'You are Kairo AI, a concise and helpful personal workbench assistant.',
  );
  const [temperature, setTemperature] = useState(aiConfig?.temperature ?? 0.7);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [imageUrlDraft, setImageUrlDraft] = useState(
    background.imageUrl.startsWith('data:') ? '' : background.imageUrl,
  );
  const [bgError, setBgError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  useEffect(() => {
    if (aiConfig) {
      setBaseUrl(aiConfig.baseUrl);
      setModel(aiConfig.model);
      setSystemPrompt(aiConfig.systemPrompt);
      setTemperature(aiConfig.temperature);
    }
  }, [aiConfig]);

  useEffect(() => {
    if (!background.imageUrl.startsWith('data:')) {
      setImageUrlDraft(background.imageUrl);
    }
  }, [background.imageUrl]);

  const activeBgTab: BgTab =
    background.type === 'transparent'
      ? 'transparent'
      : background.type === 'image'
        ? 'image'
        : 'preset';

  const glassControlColor = theme === 'dark' ? '#38bdf8' : '#141414';

  const nativeGlassBadgeText =
    platform.nativeGlass.engine === 'macos-liquid-glass'
      ? 'macOS 原生 Liquid Glass 已启用'
      : platform.nativeGlass.engine === 'macos-vibrancy'
        ? 'macOS 原生 Vibrancy 已启用'
        : platform.nativeGlass.engine === 'windows-acrylic'
          ? 'Windows 11 原生 Acrylic 已启用'
          : '当前环境已自动切换兼容磨砂模式';

  const handleSaveAi = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    try {
      await saveAiConfig({
        baseUrl: baseUrl.trim(),
        model: model.trim(),
        apiKey: apiKey.trim() || undefined,
        systemPrompt,
        temperature: Number(temperature),
      });
      setApiKey('');
      setSavedToast(mode === 'local' ? 'AI 配置已保存到本地' : 'AI 配置已加密保存到服务端');
      setTimeout(() => setSavedToast(null), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : '保存失败');
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBgError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setImageUrlDraft('');
      setBackground({ type: 'image', imageUrl: dataUrl });
    } catch (err) {
      setBgError(err instanceof Error ? err.message : '读取图片失败');
    }
  };

  const handleApplyImageUrl = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = imageUrlDraft.trim();
    if (!trimmed) return;
    setBgError(null);
    setBackground({ type: 'image', imageUrl: trimmed });
  };

  const handleLogout = () => {
    resetStore();
    logout();
  };

  const handleSwitchToLocal = () => {
    resetStore();
    enterLocalMode();
  };

  const handleExportLocalBackup = () => {
    setBackupError(null);
    try {
      const json = exportLocalDataJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `kairo-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setBackupNotice('本地数据备份已导出');
      setTimeout(() => setBackupNotice(null), 3000);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : '导出备份失败');
    }
  };

  const handleImportLocalBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupError(null);
    setBackupNotice(null);
    try {
      const text = await file.text();
      importLocalDataJson(text);
      resetStore();
      await loadAll();
      setBackupNotice('本地备份已导入并刷新工作台数据');
      setTimeout(() => setBackupNotice(null), 3000);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : '导入备份失败');
    }
  };

  const userInitial = (user?.name?.trim()?.[0] || user?.email?.trim()?.[0] || 'U').toUpperCase();

  return (
    <div className="flex h-full gap-4 p-4">
      {/* Left Navigation Rail */}
      <aside className="liquid-glass flex w-52 shrink-0 flex-col justify-between p-3 lg:w-56">
        <div>
          <div className="px-2.5 pb-3 pt-1">
            <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              设置
            </h1>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">工作台偏好与服务</p>
          </div>

          <nav className="space-y-1 p-0.5" aria-label="设置分类">
            {SETTINGS_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                    active
                      ? 'liquid-subcard-active border-[var(--accent)] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className={active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}>
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className="liquid-subcard flex items-center gap-2.5 p-2.5 text-left"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)]">
            {userInitial}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                {user?.name ?? 'User'}
              </span>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-success)]" />
            </div>
            <div className="truncate text-[10px] text-[var(--text-muted)]">{user?.email}</div>
          </div>
        </button>
      </aside>

      {/* Right Detail Canvas */}
      <div className="liquid-glass flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          <div className="mx-auto max-w-2xl space-y-5 pb-6">
            {/* TAB 1: Appearance & Wallpaper */}
            {activeTab === 'appearance' && (
              <>
                <header>
                  <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    外观与壁纸
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    切换极简主题配色，选择预设渐变或自定义壁纸
                  </p>
                </header>

                {/* Theme Mode Row */}
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        界面主题
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        卡片对比度与文字颜色随主题实时适配
                      </div>
                    </div>

                    <GlassTabs
                      aria-label="界面主题"
                      size="sm"
                      value={theme}
                      onValueChange={(next) => void setTheme(next)}
                      highlightClassName="bg-white shadow-xs dark:bg-neutral-700"
                      options={[
                        { value: 'light', label: '浅色简约', icon: <Sun /> },
                        { value: 'dark', label: '深色简约', icon: <Moon /> },
                      ]}
                    />
                  </div>
                </section>

                {/* Background Section: Presets & Custom Image ONLY */}
                <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                        <ImageIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
                        桌面背景
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        启用系统原生玻璃，或选择内置渐变主题 / 自定义图片
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <GlassTabs
                        aria-label="桌面背景模式"
                        size="sm"
                        value={activeBgTab}
                        onValueChange={(next) => setBackground({ type: next })}
                        highlightClassName="bg-white shadow-xs dark:bg-neutral-700"
                        options={BG_MODE_TABS.map((t) => ({ value: t.id, label: t.label }))}
                      />

                      <button
                        type="button"
                        onClick={() => void resetBackground()}
                        className="liquid-pill inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        title="恢复默认背景"
                      >
                        <RotateCcw className="h-3 w-3" />
                        默认
                      </button>
                    </div>
                  </div>

                  {activeBgTab === 'transparent' ? (
                    <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text-primary)]">
                          系统窗口原生玻璃
                        </span>
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                            platform.nativeGlass.supported
                              ? 'bg-[var(--status-success-bg)] text-[var(--status-success)]'
                              : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {nativeGlassBadgeText}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                        macOS 26+ 调用系统原生{' '}
                        <code className="font-mono">NSGlassEffectView</code> Liquid Glass（旧版
                        macOS 自动降级 <code className="font-mono">Vibrancy</code>），Windows 11
                        22H2+ 使用内置 <code className="font-mono">Acrylic</code> 材质，Windows 10
                        与浏览器环境自动平滑回退至兼容磨砂背景。
                      </p>
                    </div>
                  ) : activeBgTab === 'preset' ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {BACKGROUND_PRESETS.map((preset) => {
                        const selected = background.presetId === preset.id;
                        const swatchBg =
                          preset.id === 'silver'
                            ? theme === 'dark'
                              ? '#242429'
                              : '#e5e5e7'
                            : preset.previewCss;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              setBackground({ type: 'preset', presetId: preset.id })
                            }
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                              selected
                                ? 'border-[var(--accent)] bg-[var(--bg-surface)] font-medium text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-5 w-5 shrink-0 rounded-full border border-[var(--border-strong)] shadow-xs"
                                style={{ background: swatchBg }}
                              />
                              <span className="truncate">{preset.name}</span>
                            </span>
                            {selected && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleFileSelected(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="liquid-btn-primary inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 font-medium"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          选择本地图片
                        </button>

                        <form onSubmit={handleApplyImageUrl} className="flex min-w-0 flex-1 gap-2">
                          <input
                            type="url"
                            value={imageUrlDraft}
                            onChange={(e) => setImageUrlDraft(e.target.value)}
                            placeholder="或输入壁纸图片 URL (https://...)"
                            className="liquid-input min-w-0 flex-1 rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs"
                          />
                          <button
                            type="submit"
                            className="liquid-pill shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 font-medium"
                          >
                            应用
                          </button>
                        </form>

                        {background.imageUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setImageUrlDraft('');
                              setBackground({ imageUrl: '' });
                            }}
                            className="liquid-pill inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-3 py-2 text-[var(--status-danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            清除
                          </button>
                        )}
                      </div>

                      {bgError && (
                        <div className="rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-[var(--status-danger)]">
                          {bgError}
                        </div>
                      )}

                      {background.imageUrl ? (
                        <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                          <div
                            className="h-11 w-18 shrink-0 rounded-lg border border-[var(--border-subtle)] bg-cover bg-center"
                            style={{ backgroundImage: `url("${background.imageUrl}")` }}
                          />
                          <div className="min-w-0 flex-1 truncate text-[11px] text-[var(--text-secondary)]">
                            {background.imageUrl.startsWith('data:')
                              ? '已加载本地压缩壁纸（自动同步到当前账号）'
                              : background.imageUrl}
                          </div>
                          <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--status-success-bg)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--status-success)]">
                            液态玻璃已启用
                          </span>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-[var(--border-strong)] px-4 py-3 text-center text-[11px] text-[var(--text-muted)]">
                          上传本地图片或填写壁纸链接，应用自定义图片后将自动开启液态玻璃质感
                        </div>
                      )}
                    </div>
                  )}

                  {/* Fine-tune Sliders */}
                  <div className="grid grid-cols-1 gap-4 border-t border-[var(--divider)] pt-3.5 text-xs sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>背景模糊度</span>
                        <span className="tabular-nums font-mono text-[var(--text-primary)]">
                          {activeBgTab === 'transparent' ? '系统原生控制' : `${background.blur}px`}
                        </span>
                      </div>
                      {activeBgTab === 'transparent' ? (
                        <div className="flex h-7 items-center">
                          <div className="h-1.5 w-full rounded-full bg-[var(--track-bg)] opacity-45" />
                        </div>
                      ) : (
                        <div data-lg-control className="px-0.5">
                          <RangeSlider
                            label=""
                            showValue={false}
                            size="sm"
                            min={0}
                            max={24}
                            step={1}
                            value={background.blur}
                            onChange={(val) => setBackground({ blur: val })}
                            theme={theme}
                            color={glassControlColor}
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>遮罩浓度</span>
                        <span className="tabular-nums font-mono text-[var(--text-primary)]">
                          {background.dim}%
                        </span>
                      </div>
                      <div data-lg-control className="px-0.5">
                        <RangeSlider
                          label=""
                          showValue={false}
                          size="sm"
                          min={0}
                          max={75}
                          step={1}
                          value={background.dim}
                          onChange={(val) => setBackground({ dim: val })}
                          theme={theme}
                          color={glassControlColor}
                        />
                      </div>
                    </div>
                  </div>
                </section>
              </>
            )}

            {/* TAB 2: Widgets */}
            {activeTab === 'widgets' && (
              <>
                <header className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                      桌面小组件
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      控制今日总览、桌面货架与全局悬浮模块的显示状态
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void resetDefaultLayout()}
                    className="liquid-pill inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    重置默认布局
                  </button>
                </header>

                <div className="space-y-4">
                  {WIDGET_GROUPS.map((placement) => {
                    const items = WIDGET_CATALOG.filter((w) => w.placement === placement);
                    if (items.length === 0) return null;
                    return (
                      <section key={placement} className="space-y-1.5">
                        <h3 className="px-1 text-[11px] font-medium text-[var(--text-muted)]">
                          {WIDGET_PLACEMENT_LABELS[placement]}
                        </h3>
                        <div className="divide-y divide-[var(--divider)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                          {items.map((w) => {
                            const visible = !hiddenWidgets.includes(w.id);
                            return (
                              <div
                                key={w.id}
                                className="flex items-center justify-between gap-4 px-4 py-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-[var(--text-primary)]">
                                    {w.title}
                                  </div>
                                  <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                                    {w.description}
                                  </div>
                                </div>

                                <div data-lg-control className="shrink-0" title={`显示 ${w.title}`}>
                                  <Switch
                                    label=""
                                    size="sm"
                                    checked={visible}
                                    onChange={() => void toggleWidgetVisibility(w.id)}
                                    theme={theme}
                                    color={glassControlColor}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </>
            )}

            {/* TAB 3: AI Config */}
            {activeTab === 'ai' && (
              <>
                <header className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                      AI 助手配置
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      兼容 OpenAI、DeepSeek、Ollama 等接口协议，密钥加密存储
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {AI_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setBaseUrl(preset.baseUrl);
                          setModel(preset.model);
                        }}
                        className="liquid-pill whitespace-nowrap rounded-full px-3 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </header>

                <form
                  onSubmit={handleSaveAi}
                  className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs sm:grid-cols-2"
                >
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                      API Base URL
                    </label>
                    <input
                      type="url"
                      required
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className="liquid-input w-full rounded-xl bg-[var(--bg-surface)] px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                      Model 名称
                    </label>
                    <input
                      type="text"
                      required
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="gpt-4o-mini / deepseek-chat"
                      className="liquid-input w-full rounded-xl bg-[var(--bg-surface)] px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                      API Key{' '}
                      {aiConfig?.hasApiKey && (
                        <span className="font-medium text-[var(--status-success)]">
                          (已保存: {aiConfig.apiKeyPreview})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={
                        aiConfig?.hasApiKey ? '留空表示保留当前 Key' : '输入 sk-...（Ollama 可留空）'
                      }
                      className="liquid-input w-full rounded-xl bg-[var(--bg-surface)] px-3 py-2"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                      <span>Temperature</span>
                      <span className="tabular-nums font-mono text-[var(--text-primary)]">
                        {temperature}
                      </span>
                    </div>
                    <div data-lg-control className="flex h-9 items-center px-0.5">
                      <RangeSlider
                        label=""
                        showValue={false}
                        size="sm"
                        min={0}
                        max={2}
                        step={0.1}
                        value={temperature}
                        onChange={(val) => setTemperature(Math.round(val * 10) / 10)}
                        theme={theme}
                        color={glassControlColor}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
                      System Prompt
                    </label>
                    <textarea
                      rows={3}
                      value={systemPrompt}
                      onChange={(e) => setSystemPrompt(e.target.value)}
                      className="liquid-input w-full rounded-xl bg-[var(--bg-surface)] p-3 leading-relaxed"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--divider)] pt-3 sm:col-span-2">
                    <div className="text-xs">
                      {savedToast && (
                        <span className="font-medium text-[var(--status-success)]">
                          {savedToast}
                        </span>
                      )}
                      {saveError && (
                        <span className="font-medium text-[var(--status-danger)]">{saveError}</span>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="liquid-btn-primary whitespace-nowrap rounded-full px-5 py-2 text-xs font-medium"
                    >
                      保存 AI 配置
                    </button>
                  </div>
                </form>
              </>
            )}

            {/* TAB 4: Account & Sync */}
            {activeTab === 'account' && (
              <>
                <header>
                  <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    账号与同步服务
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {mode === 'local'
                      ? '本地免登录工作台状态与数据备份管理'
                      : '当前账号身份与后端节点连接状态'}
                  </p>
                </header>

                <section className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-semibold text-[var(--accent-fg)]">
                      {mode === 'local' ? <HardDrive className="h-5 w-5" /> : userInitial}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {mode === 'local' ? '本地离线工作台' : user?.name}
                      </div>
                      <div className="truncate text-xs text-[var(--text-muted)]">
                        {mode === 'local'
                          ? '免登录本地模式 · 数据保存在当前设备'
                          : user?.email}
                      </div>
                    </div>
                  </div>
                  {mode === 'local' ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                      本地离线模式
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--status-success-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--status-success)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-success)]" />
                      同步已连接
                    </span>
                  )}
                </section>

                <section className="divide-y divide-[var(--divider)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs">
                  {mode === 'local' ? (
                    <>
                      <div className="flex items-center justify-between px-4 py-3">
                        <span className="text-[var(--text-muted)]">运行模式</span>
                        <span className="text-[var(--text-primary)]">本地免登录版（离线可用）</span>
                      </div>
                      <div className="flex items-center justify-between px-4 py-3">
                        <span className="text-[var(--text-muted)]">数据存储</span>
                        <span className="text-[var(--text-primary)]">本地持久化存储（localStorage）</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between px-4 py-3">
                        <span className="text-[var(--text-muted)]">服务端地址</span>
                        <span className="font-mono text-[var(--text-primary)]">{serverUrl}</span>
                      </div>
                      <div className="flex items-center justify-between px-4 py-3">
                        <span className="text-[var(--text-muted)]">数据库引擎</span>
                        <span className="text-[var(--text-primary)]">{dbDriver ?? 'unknown'}</span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-[var(--text-muted)]">客户端平台</span>
                    <span className="text-[var(--text-primary)]">
                      {platform.os} (
                      {platform.isMac
                        ? 'macOS 优先适配'
                        : platform.isWindows
                          ? 'Windows 兼容'
                          : 'Desktop'}
                      )
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-[var(--text-muted)]">应用版本</span>
                    <span className="tabular-nums font-mono text-[var(--text-primary)]">
                      v{platform.appVersion}
                    </span>
                  </div>
                </section>

                {mode === 'local' && (
                  <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                    <div>
                      <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                        本地数据备份与迁移
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        导出任务、笔记、日程、快捷启动、番茄记录及 AI 配置为 JSON 文件，或从备份恢复。
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportLocalBackup}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card-solid)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
                        导出本地备份
                      </button>
                      <button
                        type="button"
                        onClick={() => backupInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card-solid)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                        导入本地备份
                      </button>
                      <input
                        ref={backupInputRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={handleImportLocalBackup}
                      />
                    </div>
                    {backupNotice && (
                      <p className="text-xs text-[var(--status-success)]">{backupNotice}</p>
                    )}
                    {backupError && (
                      <p className="text-xs text-[var(--status-danger)]">{backupError}</p>
                    )}
                  </section>
                )}

                <div className="flex flex-wrap justify-end gap-2">
                  {mode === 'local' ? (
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      登录 / 连接云端同步服务
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleSwitchToLocal}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <HardDrive className="h-3.5 w-3.5 text-[var(--accent)]" />
                        切换至本地免登录版
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-4 py-2 text-xs font-medium text-[var(--status-danger)] hover:opacity-90"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        退出登录 / 切换服务端地址
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
