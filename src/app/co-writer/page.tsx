'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crepe, CrepeFeature } from '@milkdown/crepe';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/nord.css';
import { coWriterClient } from '@/lib/co-writer-client';
import type { CoWriterDocPreview } from '@/services/co-writer-storage.service';
import { SurgicalEdit } from '@/components/co-writer/SurgicalEdit';
import { AutoMarkedText } from '@/components/co-writer/AutoMarkedText';
import { useUndoRedo } from '@/lib/use-undo-redo';

interface DocMeta {
  id: string;
  title: string;
}

function EditorInner({
  value,
  onChange,
}: {
  value: string;
  onChange: (md: string) => void;
}) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEditor((root) => {
    const crepe = new Crepe({
      root,
      defaultValue: value || '',
      features: {
        [CrepeFeature.Toolbar]: true,
        [CrepeFeature.TopBar]: false,
      },
    });
    crepe.on((api) => {
      api.markdownUpdated((_ctx, markdown) => {
        onChangeRef.current?.(markdown);
      });
    });
    return crepe;
  });

  return <Milkdown />;
}

export default function CoWriterPage() {
  const [docs, setDocs] = useState<CoWriterDocPreview[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [title, setTitle] = useState('Untitled draft');
  const [content, setContent] = useState('');
  const [selectedText, setSelectedText] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [markedText, setMarkedText] = useState('');
  const [isAutoMarking, setIsAutoMarking] = useState(false);
  const [historyOps, setHistoryOps] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const { state, set: setHistory, undo, redo, canUndo, canRedo } = useUndoRedo('');

  const refreshList = useCallback(async () => {
    const list = await coWriterClient.list();
    setDocs(list);
  }, []);

  const loadHistory = useCallback(async () => {
    if (!activeId) {
      setHistoryOps([]);
      return;
    }
    try {
      const res = await fetch(`/api/co-writer/history?docId=${activeId}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryOps(data.operations || []);
      }
    } catch (e) {
      console.error('[co-writer] failed to load history', e);
    }
  }, [activeId]);

  useEffect(() => {
    refreshList();
  }, [refreshList]);

  useEffect(() => {
    loadHistory();
  }, [activeId, loadHistory]);

  const loadDoc = useCallback(
    async (id: string) => {
      const doc = await coWriterClient.load(id);
      if (!doc) return;
      setActiveId(doc.id);
      setTitle(doc.title);
      setContent(doc.content);
      setMarkedText('');
      setHistory(doc.content);
    },
    [setHistory],
  );

  const newDoc = useCallback(async () => {
    const id = await coWriterClient.create('# New draft\n\nStart writing…');
    await refreshList();
    await loadDoc(id);
  }, [refreshList, loadDoc]);

  const save = useCallback(async () => {
    if (!activeId) return;
    setSaving(true);
    try {
      await coWriterClient.update(activeId, content, title);
      setStatus('Đã lưu ✓');
    } catch (e) {
      setStatus('Lưu thất bại');
    } finally {
      setSaving(false);
      setTimeout(() => setStatus(''), 1500);
    }
  }, [activeId, content, title]);

  const onContentChange = useCallback(
    (md: string) => {
      setContent(md);
      setHistory(md);
    },
    [setHistory],
  );

  const applyAutoMark = useCallback(async () => {
    if (!content.trim() || isAutoMarking) return;
    setIsAutoMarking(true);
    setStatus('Đang đánh dấu...');
    try {
      const res = await fetch('/api/co-writer/automark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: content }),
      });
      if (!res.ok) throw new Error('Failed to auto-mark');
      const data = await res.json();
      if (data.marked_text) {
        setMarkedText(data.marked_text);
        setStatus('Đã đánh dấu ✓');
      }
    } catch (e) {
      setStatus('Đánh dấu thất bại');
    } finally {
      setIsAutoMarking(false);
      setTimeout(() => setStatus(''), 1500);
    }
  }, [content, isAutoMarking]);

  const deleteDoc = useCallback(
    async (id: string) => {
      await coWriterClient.remove(id);
      if (activeId === id) {
        setActiveId(null);
        setContent('');
        setTitle('Untitled draft');
        setHistory('');
        setMarkedText('');
      }
      await refreshList();
    },
    [activeId, refreshList, setHistory],
  );

  const exportMarkdown = useCallback(() => {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title || 'draft'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [content, title]);

  return (
    <MilkdownProvider>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '240px 1fr',
          height: '100vh',
          background: 'var(--bg)',
        }}
      >
        {/* Sidebar: document list */}
        <aside
          style={{
            borderRight: '1px solid var(--border-glass)',
            padding: '16px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <button onClick={newDoc} className="glass" style={btnStyle}>
            + Tài liệu mới
          </button>
          {docs.map((d) => (
            <button
              key={d.id}
              onClick={() => loadDoc(d.id)}
              className="glass"
              style={{
                ...btnStyle,
                textAlign: 'left',
                background: d.id === activeId ? 'var(--accent)' : 'var(--bg-glass)',
                color: d.id === activeId ? 'white' : 'var(--text)',
              }}
            >
              <div style={{ fontWeight: 600, fontSize: '13px' }}>{d.title}</div>
              <div style={{ fontSize: '11px', opacity: 0.7 }}>{d.preview.slice(0, 40)}</div>
              <button
                onClick={(e) => { e.stopPropagation(); deleteDoc(d.id); }}
                title="Xóa tài liệu"
                style={{ ...btnStyle, marginTop: '4px', background: 'transparent', color: 'var(--danger, #e5484d)', border: '1px solid var(--danger, #e5484d)' }}
              >
                🗑 Xóa
              </button>
            </button>
          ))}
        </aside>

        {/* Main: editor + preview */}
        <main style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <header
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 16px',
              borderBottom: '1px solid var(--border-glass)',
            }}
          >
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tiêu đề"
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                color: 'var(--text)',
                fontSize: '16px',
                fontWeight: 700,
                outline: 'none',
              }}
            />
            <button onClick={undo} disabled={!canUndo} style={btnStyle} title="Undo">
              ↶
            </button>
            <button onClick={redo} disabled={!canRedo} style={btnStyle} title="Redo">
              ↷
            </button>
            <button onClick={exportMarkdown} style={btnStyle} title="Export Markdown">
              ⬇ Export
            </button>
            <button
              onClick={applyAutoMark}
              disabled={isAutoMarking || !content.trim()}
              style={btnStyle}
              title="Tự động đánh dấu tài liệu"
            >
              🎨 Auto Mark
            </button>
            <button
              onClick={() => setShowHistory(!showHistory)}
              disabled={!activeId}
              style={{ ...btnStyle, border: showHistory ? '1px solid var(--accent)' : undefined }}
              title="Lịch sử hiệu chỉnh AI"
            >
              📜 Lịch sử {historyOps.length > 0 ? `(${historyOps.length})` : ''}
            </button>
            <button onClick={save} disabled={saving} style={{ ...btnStyle, background: 'var(--accent)', color: 'white' }}>
              {saving ? '…' : 'Lưu'}
            </button>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{status}</span>
          </header>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              flex: 1,
              minHeight: 0,
            }}
            onMouseUp={() => {
              const sel = window.getSelection()?.toString() ?? '';
              setSelectedText(sel.trim());
            }}
          >
            {/* Left: Milkdown editor */}
            <div
              style={{
                overflowY: 'auto',
                padding: '16px',
                borderRight: '1px solid var(--border-glass)',
              }}
            >
              <EditorInner value={content} onChange={onContentChange} />
            </div>

            {/* Right: preview + surgical edit */}
            <div style={{ overflowY: 'auto', padding: '16px', position: 'relative' }}>
              <SurgicalEdit
                sourceText={selectedText}
                currentContent={state}
                docId={activeId ?? undefined}
                onAccept={(edited) => {
                  if (selectedText && content.includes(selectedText)) {
                    const next = content.replace(selectedText, edited);
                    onContentChange(next);
                  } else {
                    onContentChange(edited);
                  }
                  setSelectedText('');
                  setTimeout(loadHistory, 600);
                }}
                onReject={() => setSelectedText('')}
              />

              {showHistory && (
                <div
                  style={{
                    border: '1px solid var(--border-glass)',
                    borderRadius: '12px',
                    padding: '12px',
                    background: 'var(--bg-glass)',
                    marginBottom: '16px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <h4 style={{ fontSize: '13px', margin: 0, fontWeight: 700 }}>📜 Lịch sử hiệu chỉnh AI</h4>
                    <button
                      onClick={() => setShowHistory(false)}
                      style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', fontSize: '11px' }}
                    >
                      Đóng [x]
                    </button>
                  </div>
                  {historyOps.length === 0 ? (
                    <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontStyle: 'italic', margin: 0 }}>Chưa có lịch sử sửa đổi nào.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
                      {historyOps.map((op) => (
                        <div
                          key={op.operation_id}
                          style={{
                            padding: '8px',
                            borderRadius: '8px',
                            border: '1px solid var(--border-glass)',
                            background: 'rgba(255,255,255,0.01)',
                            fontSize: '11px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                            <span style={{ fontWeight: 600, color: 'var(--accent)', textTransform: 'uppercase' }}>{op.action}</span>
                            <span style={{ color: 'var(--text-dim)' }}>{new Date(op.created_at).toLocaleTimeString()}</span>
                          </div>
                          {op.instruction && (
                            <p style={{ margin: '0 0 6px', color: 'var(--text-main)' }}>
                              <strong>Yêu cầu:</strong> {op.instruction}
                            </p>
                          )}
                          <button
                            onClick={() => {
                              onContentChange(op.edited);
                              setStatus('Đã khôi phục ✓');
                              setTimeout(() => setStatus(''), 1500);
                            }}
                            style={{
                              padding: '4px 8px',
                              borderRadius: '4px',
                              background: 'rgba(255,255,255,0.05)',
                              border: '1px solid var(--border-glass)',
                              color: 'var(--text)',
                              cursor: 'pointer',
                              fontSize: '10px',
                            }}
                          >
                            Khôi phục bản này
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {markedText ? (
                <AutoMarkedText html={markedText} />
              ) : (
                <div
                  className="markdown-body"
                  style={{ padding: '8px 4px' }}
                  dangerouslySetInnerHTML={{ __html: renderPreview(content) }}
                />
              )}
            </div>
          </div>
        </main>
      </div>
    </MilkdownProvider>
  );
}

const btnStyle: React.CSSProperties = {
  padding: '8px 12px',
  borderRadius: '10px',
  border: '1px solid var(--border-glass)',
  background: 'var(--bg-glass)',
  color: 'var(--text)',
  cursor: 'pointer',
  fontSize: '13px',
  fontWeight: 500,
};

/** Very small Markdown → HTML for live preview (headings, bold, lists, code). */
function renderPreview(md: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = esc(md).split('\n');
  let html = '';
  let inList = false;
  const closeList = () => {
    if (inList) {
      html += '</ul>';
      inList = false;
    }
  };
  for (const raw of lines) {
    const line = raw;
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    const code = line.match(/^```(.*)$/);
    if (code) {
      closeList();
      html += '<pre><code>';
      continue;
    }
    if (line === '```') {
      html += '</code></pre>';
      continue;
    }
    if (h) {
      closeList();
      const level = h[1].length;
      html += `<h${level}>${inline(h[2])}</h${level}>`;
    } else if (li) {
      if (!inList) {
        html += '<ul>';
        inList = true;
      }
      html += `<li>${inline(li[1])}</li>`;
    } else if (line.trim() === '') {
      closeList();
    } else {
      closeList();
      html += `<p>${inline(line)}</p>`;
    }
  }
  closeList();
  return html;
}

function inline(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
}
