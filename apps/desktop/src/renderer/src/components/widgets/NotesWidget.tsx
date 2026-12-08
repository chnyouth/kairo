import type { WidgetSizeKey } from '@bentodesk/shared';
import { FileText, Pin, Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { formatShortDate } from '../../lib/date';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { BentoCard } from './BentoCard';

interface NotesWidgetProps {
  size?: WidgetSizeKey;
}

export function NotesWidget({ size = 'M' }: NotesWidgetProps) {
  const notes = useWorkbenchStore((s) => s.notes);
  const createNote = useWorkbenchStore((s) => s.createNote);
  const updateNote = useWorkbenchStore((s) => s.updateNote);
  const setActiveView = useWorkbenchStore((s) => s.setActiveView);
  const openNoteInView = useWorkbenchStore((s) => s.openNoteInView);

  const [showQuick, setShowQuick] = useState(false);
  const [quickText, setQuickText] = useState('');

  const handleQuickCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickText.trim();
    if (!trimmed) return;
    setQuickText('');
    setShowQuick(false);
    const firstLine = trimmed.split('\n')[0].slice(0, 48);
    await createNote({
      title: firstLine,
      content: trimmed,
      folder: 'Inbox',
    });
  };

  return (
    <BentoCard
      widgetId="notes"
      title="速记与文档"
      icon={<FileText className="h-3.5 w-3.5" />}
      badge={
        <span className="liquid-pill tabular-nums rounded-full px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
          {notes.length}
        </span>
      }
      onExpand={() => setActiveView('notes')}
      actions={
        <button
          type="button"
          onClick={() => setShowQuick((v) => !v)}
          title="闪念速记"
          className={`rounded-full p-1 transition ${
            showQuick ? 'liquid-pill-active' : 'liquid-pill text-[var(--text-secondary)]'
          }`}
        >
          <Plus className="h-3 w-3" />
        </button>
      }
    >
      {showQuick && (
        <form onSubmit={handleQuickCreate} className="mb-2.5 flex gap-1.5">
          <input
            autoFocus
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            placeholder="闪念速记，回车保存到 Inbox..."
            className="liquid-input min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="liquid-btn-primary rounded-xl px-3 text-xs font-medium"
          >
            保存
          </button>
        </form>
      )}

      <div
        className={`grid gap-2 ${
          size === 'S' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {notes.slice(0, size === 'S' ? 3 : size === 'M' ? 4 : 8).map((note) => (
          <div
            key={note.id}
            onClick={() => openNoteInView(note.id)}
            className="group/note liquid-subcard cursor-pointer p-3"
          >
            <div className="flex items-start justify-between gap-1.5">
              <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {note.title}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void updateNote(note.id, { pinned: !note.pinned });
                }}
                className={`shrink-0 ${
                  note.pinned
                    ? 'text-[var(--status-warning)]'
                    : 'text-[var(--text-muted)] opacity-0 group-hover/note:opacity-100'
                }`}
                title={note.pinned ? '取消置顶' : '置顶'}
              >
                <Pin className="h-3 w-3" />
              </button>
            </div>
            <p
              className={`mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)] ${
                size === 'L' ? 'line-clamp-3' : 'line-clamp-2'
              }`}
            >
              {note.content.replace(/[#*`>-]/g, '').trim() || '空白笔记'}
            </p>
            <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>{note.folder}</span>
              <span className="tabular-nums">{formatShortDate(note.updatedAt)}</span>
            </div>
          </div>
        ))}
      </div>
    </BentoCard>
  );
}
