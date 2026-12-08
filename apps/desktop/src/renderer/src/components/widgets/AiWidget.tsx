import type { WidgetSizeKey } from '@bentodesk/shared';
import { Bot, Send, Settings2, Sparkles } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { streamAiChat } from '../../lib/api';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { BentoCard } from './BentoCard';

interface AiWidgetProps {
  size?: WidgetSizeKey;
}

export function AiWidget({ size = 'M' }: AiWidgetProps) {
  const aiConfig = useWorkbenchStore((s) => s.aiConfig);
  const activeConversationId = useWorkbenchStore((s) => s.activeConversationId);
  const messagesByConversation = useWorkbenchStore((s) => s.messagesByConversation);
  const refreshConversationsAndMessages = useWorkbenchStore(
    (s) => s.refreshConversationsAndMessages,
  );
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);
  const setAiDrawerOpen = useWorkbenchStore((s) => s.setAiDrawerOpen);

  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamBuffer, setStreamBuffer] = useState('');
  const [pendingUserMsg, setPendingUserMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const history = activeConversationId
    ? messagesByConversation[activeConversationId] ?? []
    : [];

  const sendPrompt = async (promptText: string, includeContext: boolean) => {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;

    setError(null);
    setStreaming(true);
    setPendingUserMsg(trimmed);
    setStreamBuffer('');
    let resolvedConvId = activeConversationId ?? undefined;

    try {
      await streamAiChat(
        {
          conversationId: resolvedConvId,
          message: trimmed,
          includeWorkbenchContext: includeContext,
        },
        {
          onMeta: (convId) => {
            resolvedConvId = convId;
          },
          onDelta: (chunk) => {
            setStreamBuffer((prev) => prev + chunk);
          },
          onDone: (convId) => {
            resolvedConvId = convId;
          },
          onError: (msg) => {
            setError(msg);
          },
        },
      );
      if (resolvedConvId) {
        await refreshConversationsAndMessages(resolvedConvId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 调用失败');
    } finally {
      setStreaming(false);
      setPendingUserMsg(null);
      setStreamBuffer('');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = input;
    setInput('');
    void sendPrompt(text, true);
  };

  return (
    <BentoCard
      widgetId="ai"
      title="AI 助手"
      icon={<Bot className="h-3.5 w-3.5" />}
      onExpand={() => setActiveView('ai')}
      badge={
        <span className="liquid-pill truncate rounded-full px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
          {aiConfig?.model ?? '未配置'}
        </span>
      }
      actions={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAiDrawerOpen(true)}
            className="liquid-pill rounded-full px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
            title="在右侧悬浮抽屉中继续"
          >
            浮窗
          </button>
          <button
            type="button"
            onClick={() => void sendPrompt('请结合我今天的待办任务和日程，给出精简的今日执行优先级建议。', true)}
            disabled={streaming}
            className="liquid-pill inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-medium text-[var(--accent)] disabled:opacity-50"
            title="结合今日待办与日程总结"
          >
            <Sparkles className="h-3 w-3" />
            今日总结
          </button>
        </div>
      }
    >
      <div className="flex h-full flex-col justify-between gap-2">
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
          {history.length === 0 && !pendingUserMsg ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 py-6 text-center text-[var(--text-muted)]">
              <p>支持 OpenAI / DeepSeek / Gemini / 本地 Ollama</p>
              {!aiConfig?.hasApiKey && (
                <button
                  type="button"
                  onClick={() => setActiveView('settings')}
                  className="liquid-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] text-[var(--text-primary)]"
                >
                  <Settings2 className="h-3 w-3" />
                  前往配置模型与 API Key
                </button>
              )}
            </div>
          ) : (
            <>
              {history.slice(size === 'L' ? -10 : -4).map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl px-3 py-2 ${
                    msg.role === 'user'
                      ? 'ml-8 bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                      : 'liquid-subcard mr-4 text-[var(--text-primary)]'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <div className="liquid-markdown text-xs">
                      <Markdown remarkPlugins={[remarkGfm]}>{msg.content}</Markdown>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  )}
                </div>
              ))}
              {pendingUserMsg && (
                <div className="ml-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 py-2">
                  {pendingUserMsg}
                </div>
              )}
              {streaming && (
                <div className="liquid-subcard mr-4 px-3 py-2">
                  {streamBuffer ? (
                    <div className="liquid-markdown text-xs">
                      <Markdown remarkPlugins={[remarkGfm]}>{streamBuffer}</Markdown>
                    </div>
                  ) : (
                    <span className="text-[var(--text-muted)]">思考中...</span>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2.5 py-1 text-[11px] text-[var(--status-danger)]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex gap-1.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="向 AI 提问（自动携带今日工作台上下文）..."
            className="liquid-input min-w-0 flex-1 rounded-xl px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={streaming}
            className="liquid-btn-primary inline-flex items-center justify-center rounded-xl px-3"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </BentoCard>
  );
}
