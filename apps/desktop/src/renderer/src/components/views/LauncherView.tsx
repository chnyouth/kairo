import type { PlatformType, ShortcutItem, ShortcutType } from '@bentodesk/shared';
import { AppWindow, Globe, Play, Plus, Terminal, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { type ClientPlatform, executeShortcut, isShortcutCompatible } from '../../lib/platform';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { ConfirmDialog } from '../layout/ConfirmDialog';

interface LauncherViewProps {
  platform: ClientPlatform;
}

export function LauncherView({ platform }: LauncherViewProps) {
  const shortcuts = useWorkbenchStore((s) => s.shortcuts);
  const createShortcut = useWorkbenchStore((s) => s.createShortcut);
  const updateShortcut = useWorkbenchStore((s) => s.updateShortcut);
  const deleteShortcut = useWorkbenchStore((s) => s.deleteShortcut);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<ShortcutType>('url');
  const [target, setTarget] = useState('');
  const [category, setCategory] = useState('General');
  const [itemPlatform, setItemPlatform] = useState<PlatformType>('all');
  const [runLog, setRunLog] = useState<string>('');
  const [pendingDeleteShortcut, setPendingDeleteShortcut] = useState<ShortcutItem | null>(null);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !target.trim()) return;
    await createShortcut({
      title: title.trim(),
      type,
      target: target.trim(),
      category: category.trim() || 'General',
      platform: itemPlatform,
      pinned: true,
    });
    setTitle('');
    setTarget('');
  };

  const handleExecute = async (item: ShortcutItem) => {
    setRunLog(`正在执行: ${item.title}...`);
    const res = await executeShortcut(item);
    if (res.ok) {
      setRunLog(res.output ? `[成功] ${item.title}\n${res.output}` : `[成功] 已启动 ${item.title}`);
    } else {
      setRunLog(`[失败] ${item.title}\n${res.error ?? '未知错误'}`);
    }
  };

  return (
    <div className="flex h-full gap-4 p-4">
      <div className="liquid-glass flex min-w-0 flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">快捷入口 / 书签 / 本地命令</h2>
          <span className="liquid-pill rounded-full px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
            当前系统: {platform.isMac ? 'macOS (darwin)' : platform.isWindows ? 'Windows (win32)' : platform.os}
          </span>
        </div>

        <form onSubmit={handleAdd} className="liquid-subcard mb-4 flex flex-wrap items-center gap-2 p-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="名称 (如 GitHub)"
            className="liquid-input h-8 w-36 rounded-xl px-2.5 text-xs"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as ShortcutType)}
            className="liquid-input h-8 rounded-xl px-2 text-xs"
          >
            <option value="url">网页链接 (URL)</option>
            <option value="app">本地应用 / 文件</option>
            <option value="command">Shell 命令</option>
          </select>
          <input
            type="text"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={
              type === 'url'
                ? 'https://...'
                : type === 'app'
                  ? '/Applications/Safari.app 或 C:\\...'
                  : 'git status'
            }
            className="liquid-input h-8 min-w-44 flex-1 rounded-xl px-2.5 text-xs"
          />
          <select
            value={itemPlatform}
            onChange={(e) => setItemPlatform(e.target.value as PlatformType)}
            className="liquid-input h-8 rounded-xl px-2 text-xs"
          >
            <option value="all">全平台通用</option>
            <option value="darwin">仅 macOS</option>
            <option value="win32">仅 Windows</option>
          </select>
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="分类"
            className="liquid-input h-8 w-20 rounded-xl px-2 text-xs"
          />
          <button
            type="submit"
            className="liquid-btn-primary inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-3.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            添加
          </button>
        </form>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {shortcuts.length === 0 ? (
            <div className="flex h-full items-center justify-center py-12 text-xs text-[var(--text-muted)]">
              暂无快捷入口，使用上方表单添加常用网址、应用或命令
            </div>
          ) : (
            shortcuts.map((item) => {
            const compatible = isShortcutCompatible(item.platform, platform.os);
            return (
              <div
                key={item.id}
                className={`liquid-subcard flex items-center justify-between gap-3 px-3 py-2.5 text-xs ${
                  compatible ? '' : 'opacity-50'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="liquid-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
                    {item.type === 'url' ? (
                      <Globe className="h-4 w-4 text-[var(--status-info)]" />
                    ) : item.type === 'app' ? (
                      <AppWindow className="h-4 w-4 text-[var(--status-warning)]" />
                    ) : (
                      <Terminal className="h-4 w-4 text-[var(--status-success)]" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-medium">
                      <span className="truncate">{item.title}</span>
                      <span className="liquid-pill rounded-full px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                        {item.platform === 'all' ? '通用' : item.platform}
                      </span>
                      <span className="liquid-pill rounded-full px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                        {item.category}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                      {item.target}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void updateShortcut(item.id, { pinned: !item.pinned })}
                    className={`liquid-pill whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] ${
                      item.pinned ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {item.pinned ? '已固定首页' : '固定到首页'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExecute(item)}
                    className="liquid-btn-primary inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-medium"
                  >
                    <Play className="h-3 w-3" />
                    启动
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteShortcut(item)}
                    aria-label="删除快捷入口"
                    title="删除快捷入口"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
          )}
        </div>
      </div>

      <div className="liquid-glass flex w-80 shrink-0 flex-col p-4">
        <h3 className="mb-2 text-xs font-semibold">命令执行输出终端</h3>
        <pre className="liquid-input min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-2xl p-3 font-mono text-[11px] text-[var(--text-secondary)]">
          {runLog || '点击任意快捷入口「启动」后，命令输出与状态将显示在这里。'}
        </pre>
      </div>
      <ConfirmDialog
        open={pendingDeleteShortcut !== null}
        title="确认删除快捷入口？"
        description={pendingDeleteShortcut ? `「${pendingDeleteShortcut.title}」删除后无法恢复。` : ''}
        confirmLabel="确认删除"
        destructive
        onCancel={() => setPendingDeleteShortcut(null)}
        onConfirm={() => {
          if (pendingDeleteShortcut) {
            void deleteShortcut(pendingDeleteShortcut.id);
            setPendingDeleteShortcut(null);
          }
        }}
      />
    </div>
  );
}
