import { Bot, Plus, Send, Settings2, Sparkles, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { streamAiChat } from '../../lib/api';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { ConfirmDialog } from '../layout/ConfirmDialog';

export function AiView() {
  const aiConfig = useWorkbenchStore((s) => s.aiConfig);
  const conversations = useWorkbenchStore((s) => s.conversations);
  const activeConversationId = useWorkbenchStore((s) => s.activeConversationId);
  const messagesByConversation = useWorkbenchStore((s) => s.messagesByConversation);
  const selectConversation = useWorkbenchStore((s) => s.selectConversation);
  const createNewConversation = useWorkbenchStore((s) => s.createNewConversation);
  const removeConversation = useWorkbenchStore((s) => s.removeConversation);
  const refreshConversationsAndMessages = useWorkbenchStore(
    (s) => s.refreshConversationsAndMessages,
  );
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);

  const [input, setInput] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [streaming, setStreaming] = useState(false);
  const [streamBuffer, setStreamBuffer] = useState('');
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteConvId, setPendingDeleteConvId] = useState<string | null>(null);

  const pendingDeleteConv = useMemo(
    () => (pendingDeleteConvId ? conversations.find((c) => c.id === pendingDeleteConvId) ?? null : null),
    [conversations, pendingDeleteConvId],
  );

  const messages = activeConversationId
    ? messagesByConversation[activeConversationId] ?? []
    : [];

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || streaming) return;

    setInput('');
    setError(null);
    setStreaming(true);
    setPendingUser(text);
    setStreamBuffer('');

    let targetConvId = activeConversationId ?? undefined;

    try {
      await streamAiChat(
        {
          conversationId: targetConvId,
          message: text,
          includeWorkbenchContext: includeContext,
        },
        {
          onMeta: (id) => {
            targetConvId = id;
          },
          onDelta: (chunk) => {
            setStreamBuffer((prev) => prev + chunk);
          },
          onDone: (id) => {
            targetConvId = id;
          },
          onError: (msg) => {
            setError(msg);
          },
        },
      );
      if (targetConvId) {
        await refreshConversationsAndMessages(targetConvId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送失败');
    } finally {
      setStreaming(false);
      setPendingUser(null);
      setStreamBuffer('');
    }
  };

  return (
    <div className="flex h-full gap-4 p-4">
      <div className="liquid-glass flex w-64 shrink-0 flex-col p-3.5">
        <button
          type="button"
          onClick={() => void createNewConversation('新对话')}
          className="liquid-btn-primary mb-3 flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium"
        >
          <Plus className="h-3.5 w-3.5" />
          新建对话
        </button>

        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-0.5">
          {conversations.map((conv) => (
            <div
              key={conv.id}
              onClick={() => void selectConversation(conv.id)}
              className={`group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                activeConversationId === conv.id
                  ? 'liquid-subcard liquid-subcard-active text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span className="truncate">{conv.title}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingDeleteConvId(conv.id);
                }}
                aria-label="删除对话"
                title="删除对话"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] group-hover:opacity-100 focus-visible:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setActiveView('settings')}
          className="liquid-pill mt-3 flex items-center justify-center gap-1.5 rounded-full py-2 text-xs text-[var(--text-secondary)]"
        >
          <Settings2 className="h-3.5 w-3.5" />
          模型：{aiConfig?.model ?? '未设置'}
        </button>
      </div>

      <div className="liquid-glass flex min-w-0 flex-1 flex-col p-4">
        <div className="liquid-divider mb-3 flex items-center justify-between border-b pb-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Bot className="h-4 w-4 text-[var(--accent)]" />
            <span>Kairo AI 助手</span>
            <span className="liquid-pill rounded-full px-2.5 py-0.5 text-[10px] font-normal text-[var(--text-muted)]">
              {aiConfig?.baseUrl}
            </span>
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            自动携带今日待办与日程上下文
          </label>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-2 text-xs">
          {messages.length === 0 && !pendingUser ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
              <Bot className="h-8 w-8 text-[var(--accent)] opacity-60" />
              <p>输入问题开始对话，支持 OpenAI / DeepSeek / Gemini / Ollama</p>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`max-w-3xl rounded-2xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'ml-auto border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'liquid-subcard mr-auto'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <div className="liquid-markdown text-sm">
                      <Markdown remarkPlugins={[remarkGfm]}>{msg.content}</Markdown>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  )}
                </div>
              ))}
              {pendingUser && (
                <div className="ml-auto max-w-3xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-4 py-3">
                  {pendingUser}
                </div>
              )}
              {streaming && (
                <div className="liquid-subcard mr-auto max-w-3xl px-4 py-3">
                  {streamBuffer ? (
                    <div className="liquid-markdown text-sm">
                      <Markdown remarkPlugins={[remarkGfm]}>{streamBuffer}</Markdown>
                    </div>
                  ) : (
                    <span className="text-[var(--text-muted)]">正在生成回复...</span>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {error && (
          <div className="mt-2 rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
            {error}
          </div>
        )}

        <form onSubmit={handleSend} className="mt-3 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="输入你的问题，回车发送..."
            className="liquid-input flex-1 rounded-full px-4 py-2.5 text-xs"
          />
          <button
            type="submit"
            disabled={streaming}
            className="liquid-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-medium"
          >
            <Send className="h-3.5 w-3.5" />
            发送
          </button>
        </form>
      </div>
      <ConfirmDialog
        open={pendingDeleteConv !== null}
        title="确认删除对话？"
        description={pendingDeleteConv ? `「${pendingDeleteConv.title}」及其聊天记录删除后无法恢复。` : ''}
        confirmLabel="确认删除"
        destructive
        onCancel={() => setPendingDeleteConvId(null)}
        onConfirm={() => {
          if (pendingDeleteConv) {
            void removeConversation(pendingDeleteConv.id);
            setPendingDeleteConvId(null);
          }
        }}
      />
    </div>
  );
}
