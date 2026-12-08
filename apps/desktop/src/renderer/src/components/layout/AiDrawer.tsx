import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bot, Maximize2, Send, Sparkles, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { streamAiChat } from '../../lib/api';
import { useWorkbenchStore } from '../../stores/workbenchStore';

export function AiDrawer() {
  const open = useWorkbenchStore((s) => s.aiDrawerOpen);
  const setOpen = useWorkbenchStore((s) => s.setAiDrawerOpen);
  const aiConfig = useWorkbenchStore((s) => s.aiConfig);
  const activeConversationId = useWorkbenchStore((s) => s.activeConversationId);
  const messagesByConversation = useWorkbenchStore((s) => s.messagesByConversation);
  const refreshConversationsAndMessages = useWorkbenchStore(
    (s) => s.refreshConversationsAndMessages,
  );
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);

  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamBuffer, setStreamBuffer] = useState('');
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  const history = activeConversationId
    ? messagesByConversation[activeConversationId] ?? []
    : [];

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;

    setError(null);
    setStreaming(true);
    setPendingUser(trimmed);
    setStreamBuffer('');
    let convId = activeConversationId ?? undefined;

    try {
      await streamAiChat(
        {
          conversationId: convId,
          message: trimmed,
          includeWorkbenchContext: true,
        },
        {
          onMeta: (id) => {
            convId = id;
          },
          onDelta: (chunk) => {
            setStreamBuffer((prev) => prev + chunk);
          },
          onDone: (id) => {
            convId = id;
          },
          onError: (msg) => {
            setError(msg);
          },
        },
      );
      if (convId) {
        await refreshConversationsAndMessages(convId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 调用失败');
    } finally {
      setStreaming(false);
      setPendingUser(null);
      setStreamBuffer('');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = input;
    setInput('');
    void sendPrompt(text);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={reduceMotion ? { opacity: 0 } : { x: 'calc(100% + 24px)', opacity: 0 }}
          animate={reduceMotion ? { opacity: 1 } : { x: 0, opacity: 1 }}
          exit={
            reduceMotion
              ? { opacity: 0, transition: { duration: 0.14 } }
              : {
                  x: 'calc(100% + 24px)',
                  opacity: 0,
                  transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
                }
          }
          transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
          className="liquid-modal fixed bottom-20 right-4 top-14 z-40 flex w-96 max-w-[92vw] flex-col overflow-hidden p-4"
        >
      <div className="liquid-divider flex items-center justify-between border-b pb-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="liquid-pill flex h-7 w-7 items-center justify-center rounded-full text-[var(--accent)]">
            <Bot className="h-4 w-4" />
          </span>
          <div>
            <div>AI 悬浮副驾</div>
            <div className="text-[10px] font-normal text-[var(--text-muted)]">
              {aiConfig?.model ?? '未配置模型'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void sendPrompt('请结合我今天的待办与日程，给出精简的执行优先级建议。')}
            disabled={streaming}
            className="liquid-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium text-[var(--accent)]"
          >
            <Sparkles className="h-3 w-3" />
            今日建议
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setActiveView('ai');
            }}
            title="在全屏 AI 视图中打开"
            className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto py-3 pr-1 text-xs">
        {history.length === 0 && !pendingUser ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)]">
            <p>随时从侧边呼出 AI 副驾，不打断当前页面</p>
            {!aiConfig?.hasApiKey && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setActiveView('settings');
                }}
                className="liquid-pill rounded-full px-3 py-1 text-[11px] text-[var(--text-primary)]"
              >
                前往设置 API Key
              </button>
            )}
          </div>
        ) : (
          <>
            {history.slice(-10).map((msg) => (
              <div
                key={msg.id}
                className={`rounded-2xl px-3 py-2.5 ${
                  msg.role === 'user'
                    ? 'ml-8 border border-[var(--border-subtle)] bg-[var(--accent-soft)]'
                    : 'liquid-subcard mr-3'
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
            {pendingUser && (
              <div className="ml-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 py-2.5">
                {pendingUser}
              </div>
            )}
            {streaming && (
              <div className="liquid-subcard mr-3 px-3 py-2.5">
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
        <div className="mb-2 rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-1.5 text-[11px] text-[var(--status-danger)]">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-1.5 pt-1">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="随时提问（自动携带今日工作台上下文）..."
          className="liquid-input min-w-0 flex-1 rounded-full px-3.5 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={streaming}
          className="liquid-btn-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
