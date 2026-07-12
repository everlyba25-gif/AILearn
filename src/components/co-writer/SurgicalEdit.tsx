'use client';

import React, { useState } from 'react';
import { renderWordDiff } from '@/lib/text-diff';

export type EditAction = 'rewrite' | 'shorten' | 'expand';

const ACTIONS: { id: EditAction; label: string }[] = [
  { id: 'rewrite', label: '✍️ Rewrite' },
  { id: 'shorten', label: '⤵ Shorten' },
  { id: 'expand', label: '⤴ Expand' },
];

type Phase = 'idle' | 'editing' | 'preview' | 'error';

interface SurgicalEditProps {
  /** The text the user selected in the editor. */
  sourceText: string;
  /** Full current document content (for diff context). */
  currentContent: string;
  /** Document id, passed through to tag the operation in history (item #4). */
  docId?: string;
  /** Called with the accepted edited text (already replaced into content by parent). */
  onAccept: (editedText: string) => void;
  /** Called when the user rejects the suggestion. */
  onReject: () => void;
}

/**
 * Surgical editing: select text -> (optionally) give a free-form instruction ->
 * choose an action -> stream the edit from the EditAgent API -> show a word-level
 * diff (green additions / red removals) -> accept (replace) or reject (keep
 * original). Non-destructive: the parent keeps the original until accept.
 */
export function SurgicalEdit({
  sourceText,
  currentContent,
  docId,
  onAccept,
  onReject,
}: SurgicalEditProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [edited, setEdited] = useState('');
  const [error, setError] = useState('');
  const [instruction, setInstruction] = useState('');
  const [source, setSource] = useState<'none' | 'rag' | 'web'>('none');

  const run = async (action: EditAction) => {
    if (!sourceText) return;
    setPhase('editing');
    setError('');
    setEdited('');
    try {
      const { coWriterClient } = await import('@/lib/co-writer-client');
      await coWriterClient.edit(
        {
          text: sourceText,
          action,
          instruction: instruction.trim() || undefined,
          docId,
          source: source === 'none' ? undefined : source,
          projectId: source === 'rag' ? 1 : undefined,
        },
        (chunk) => {
          setEdited((prev) => prev + chunk);
        },
      );
      setPhase('preview');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Edit failed');
      setPhase('error');
    }
  };

  if (!sourceText) {
    return (
      <div style={{ fontSize: '12px', color: 'var(--text-dim)', padding: '4px 0 12px' }}>
        Chọn văn bản để chỉnh sửa phẫu thuật.
      </div>
    );
  }

  if (phase === 'idle') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
        <input
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Hướng dẫn tuỳ chọn (vd: viết theo giọng trang trọng hơn)"
          style={{
            background: 'var(--bg)',
            border: '1px solid var(--border-glass)',
            borderRadius: '8px',
            padding: '6px 10px',
            color: 'var(--text)',
            fontSize: '12px',
            outline: 'none',
          }}
        />

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', margin: '4px 0' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Tham chiếu nguồn:</span>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as any)}
            style={{
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid var(--border-glass)',
              background: 'var(--bg-glass)',
              color: 'var(--text)',
              fontSize: '11px',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="none">Không dùng</option>
            <option value="rag">📚 Tri thức (RAG)</option>
            <option value="web">🌐 Tìm kiếm Web</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {ACTIONS.map((a) => (
            <button
              key={a.id}
              onClick={() => run(a.id)}
              className="glass"
              style={btnStyle}
            >
              {a.label}
            </button>
          ))}
          <span style={{ fontSize: '11px', color: 'var(--text-dim)', alignSelf: 'center' }}>
            “{sourceText.slice(0, 28)}…”
          </span>
        </div>
      </div>
    );
  }

  if (phase === 'editing') {
    return <div style={boxStyle}>⏳ Đang chỉnh sửa…</div>;
  }

  if (phase === 'error') {
    return (
      <div style={{ ...boxStyle, borderColor: 'var(--danger, #e5484d)' }}>
        ⚠️ {error}
        <button onClick={onReject} style={{ ...btnStyle, marginLeft: '8px' }}>
          Đóng
        </button>
      </div>
    );
  }

  return (
    <div style={{ ...boxStyle, display: 'block' }}>
      <div style={{ fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>Xem trước thay đổi</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
        <div style={paneStyle}>
          <div style={paneLabel}>Gốc</div>
          <div dangerouslySetInnerHTML={{ __html: renderWordDiff(sourceText, edited).original }} />
        </div>
        <div style={paneStyle}>
          <div style={paneLabel}>Đã sửa</div>
          <div dangerouslySetInnerHTML={{ __html: renderWordDiff(sourceText, edited).edited }} />
        </div>
      </div>

      {source !== 'none' && (
        <div style={{ marginTop: '10px', fontSize: '11px', color: 'var(--text-dim)', background: 'rgba(255, 255, 255, 0.02)', padding: '6px 8px', borderRadius: '6px' }}>
          ℹ️ Grounded using: <strong style={{ color: 'var(--text)' }}>{source === 'rag' ? '📚 Project Knowledge Base' : '🌐 Web Search'}</strong>
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
        <button
          onClick={() => {
            onAccept(edited);
            setPhase('idle');
            setEdited('');
          }}
          style={{ ...btnStyle, background: 'var(--accent)', color: 'white' }}
        >
          ✓ Chấp nhận
        </button>
        <button
          onClick={() => {
            onReject();
            setPhase('idle');
            setEdited('');
          }}
          style={btnStyle}
        >
          ✕ Từ chối
        </button>
      </div>
    </div>
  );
}

const btnStyle: React.CSSProperties = {
  padding: '6px 10px',
  borderRadius: '8px',
  border: '1px solid var(--border-glass)',
  background: 'var(--bg-glass)',
  color: 'var(--text)',
  cursor: 'pointer',
  fontSize: '12px',
  fontWeight: 500,
};

const boxStyle: React.CSSProperties = {
  border: '1px solid var(--border-glass)',
  borderRadius: '10px',
  padding: '10px',
  marginBottom: '12px',
  background: 'var(--bg-glass)',
  fontSize: '13px',
};

const paneStyle: React.CSSProperties = {
  border: '1px solid var(--border-glass)',
  borderRadius: '8px',
  padding: '8px',
  background: 'var(--bg)',
  fontSize: '12px',
  whiteSpace: 'pre-wrap',
};

const paneLabel: React.CSSProperties = {
  fontSize: '10px',
  color: 'var(--text-dim)',
  marginBottom: '4px',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};
