import { Eye, Folder, Pin, Plus, Save, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatRelativeDateTime } from '../../lib/date';
import { useWorkbenchStore } from '../../stores/workbenchStore';
import { ConfirmDialog } from '../layout/ConfirmDialog';

export function NotesView() {
  const notes = useWorkbenchStore((s) => s.notes);
  const selectedNoteId = useWorkbenchStore((s) => s.selectedNoteId);
  const setSelectedNoteId = useWorkbenchStore((s) => s.setSelectedNoteId);
  const createNote = useWorkbenchStore((s) => s.createNote);
  const updateNote = useWorkbenchStore((s) => s.updateNote);
  const deleteNote = useWorkbenchStore((s) => s.deleteNote);

  const [search, setSearch] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('All');
  const [previewMode, setPreviewMode] = useState<'split' | 'edit' | 'preview'>('split');

  const [draftTitle, setDraftTitle] = useState('');
  const [draftFolder, setDraftFolder] = useState('Inbox');
  const [draftContent, setDraftContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const folders = useMemo(() => {
    const set = new Set<string>(['Inbox']);
    for (const n of notes) set.add(n.folder);
    return ['All', ...Array.from(set)];
  }, [notes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (selectedFolder !== 'All' && n.folder !== selectedFolder) return false;
      if (q && !`${n.title}\n${n.content}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [notes, selectedFolder, search]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? filtered[0] ?? null,
    [notes, selectedNoteId, filtered],
  );

  const isDirty = Boolean(
    activeNote &&
      (draftTitle !== activeNote.title ||
        draftFolder !== activeNote.folder ||
        draftContent !== activeNote.content),
  );

  useEffect(() => {
    if (activeNote) {
      setDraftTitle(activeNote.title);
      setDraftFolder(activeNote.folder);
      setDraftContent(activeNote.content);
    }
  }, [activeNote?.id]);

  const handleSave = useCallback(async () => {
    if (!activeNote) return;
    setSaving(true);
    try {
      await updateNote(activeNote.id, {
        title: draftTitle.trim() || '未命名笔记',
        folder: draftFolder.trim() || 'Inbox',
        content: draftContent,
      });
    } finally {
      setSaving(false);
    }
  }, [activeNote, draftContent, draftFolder, draftTitle, updateNote]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeNote && !saving) {
          void handleSave();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeNote, handleSave, saving]);

  const handleCreate = async () => {
    const created = await createNote({
      title: '未命名笔记',
      content: '# 新建笔记\n\n',
      folder: selectedFolder === 'All' ? 'Inbox' : selectedFolder,
    });
    setSelectedNoteId(created.id);
    setDraftTitle(created.title);
    setDraftFolder(created.folder);
    setDraftContent(created.content);
  };

  const pendingDeleteNote = useMemo(
    () => (pendingDeleteId ? notes.find((n) => n.id === pendingDeleteId) ?? null : null),
    [notes, pendingDeleteId],
  );

  return (
    <div className="flex h-full gap-4 p-4">
      {/* Left list */}
      <div className="liquid-glass flex w-72 shrink-0 flex-col p-3.5">
        <div className="mb-2.5 flex items-center gap-1.5">
          <div className="liquid-input flex flex-1 items-center gap-1.5 rounded-full px-3 py-1.5">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索笔记..."
              className="min-w-0 flex-1 bg-transparent text-xs outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleCreate()}
            className="liquid-btn-primary rounded-full p-2"
            title="新建笔记"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {folders.map((folder) => (
            <button
              key={folder}
              type="button"
              onClick={() => setSelectedFolder(folder)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] transition ${
                selectedFolder === folder
                  ? 'liquid-pill-active'
                  : 'liquid-pill text-[var(--text-secondary)]'
              }`}
            >
              <Folder className="h-2.5 w-2.5" />
              {folder}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-0.5">
          {filtered.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center text-xs text-[var(--text-muted)]">
              <span>{search.trim() ? '未找到匹配的笔记' : '当前文件夹暂无笔记'}</span>
            </div>
          ) : (
            filtered.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => setSelectedNoteId(note.id)}
                className={`liquid-subcard w-full p-2.5 text-left ${
                  activeNote?.id === note.id ? 'liquid-subcard-active' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-medium">{note.title}</span>
                  {note.pinned && <Pin className="h-3 w-3 shrink-0 text-[var(--status-warning)]" />}
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                  <span>{note.folder}</span>
                  <span>{formatRelativeDateTime(note.updatedAt)}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Editor */}
      <div className="liquid-glass flex min-w-0 flex-1 flex-col p-4">
        {activeNote ? (
          <>
            <div className="liquid-divider mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none"
                />
                <input
                  type="text"
                  value={draftFolder}
                  onChange={(e) => setDraftFolder(e.target.value)}
                  className="liquid-input w-28 rounded-full px-3 py-1 text-xs"
                  placeholder="文件夹"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <div className="liquid-segmented flex">
                  {(['edit', 'split', 'preview'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPreviewMode(m)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        previewMode === m
                          ? 'liquid-pill text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {m === 'edit' ? '编辑' : m === 'split' ? '分屏' : '预览'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void updateNote(activeNote.id, { pinned: !activeNote.pinned })
                  }
                  className={`liquid-pill rounded-full p-2 ${
                    activeNote.pinned ? 'text-[var(--status-warning)]' : 'text-[var(--text-muted)]'
                  }`}
                  title="置顶"
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>

                {isDirty && (
                  <span className="whitespace-nowrap text-[11px] font-medium text-[var(--status-warning)]">
                    未保存
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="liquid-btn-primary inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? '保存中...' : '保存'}
                </button>

                <button
                  type="button"
                  onClick={() => setPendingDeleteId(activeNote.id)}
                  aria-label="删除笔记"
                  className="liquid-pill rounded-full p-2 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)]"
                  title="删除笔记"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2">
              {previewMode !== 'preview' && (
                <textarea
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  placeholder="支持 Markdown 语法..."
                  className={`liquid-input h-full resize-none rounded-2xl p-3.5 font-mono text-xs leading-relaxed ${
                    previewMode === 'edit' ? 'md:col-span-2' : ''
                  }`}
                />
              )}

              {previewMode !== 'edit' && (
                <div
                  className={`liquid-subcard h-full overflow-y-auto p-4 text-xs leading-relaxed ${
                    previewMode === 'preview' ? 'md:col-span-2' : ''
                  }`}
                >
                  <div className="mb-2 flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                    <Eye className="h-3 w-3" />
                    Markdown 预览
                  </div>
                  <div className="liquid-markdown text-sm">
                    <Markdown remarkPlugins={[remarkGfm]}>{draftContent || '*暂无内容*'}</Markdown>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-xs text-[var(--text-muted)]">
            <span>选择左侧笔记或创建一篇新笔记</span>
            <button
              type="button"
              onClick={() => void handleCreate()}
              className="liquid-btn-primary rounded-full px-4 py-1.5"
            >
              新建笔记
            </button>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={pendingDeleteNote !== null}
        title="确认删除笔记？"
        description={pendingDeleteNote ? `「${pendingDeleteNote.title}」删除后无法恢复。` : ''}
        confirmLabel="确认删除"
        destructive
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => {
          if (pendingDeleteNote) {
            void deleteNote(pendingDeleteNote.id);
            setPendingDeleteId(null);
          }
        }}
      />
    </div>
  );
}
