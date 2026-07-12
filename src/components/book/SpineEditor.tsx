'use client';

import React, { useState } from 'react';
import { ArrowUp, ArrowDown, Plus, Trash2, Check, HelpCircle } from 'lucide-react';
import type { Spine, Chapter } from '@/services/living-book/book.models';

const CONTENT_TYPES = [
  { value: 'theory', label: 'Theory', desc: 'Lý thuyết sâu kèm ví dụ & flashcards.' },
  { value: 'derivation', label: 'Derivation', desc: 'Giải thích chi tiết từng bước chứng minh.' },
  { value: 'history', label: 'History', desc: 'Dòng thời gian sự kiện lịch sử & câu hỏi ôn tập.' },
  { value: 'practice', label: 'Practice', desc: 'Thực hành lập trình có bài tập và hướng dẫn.' },
  { value: 'concept', label: 'Concept', desc: 'Định nghĩa khái niệm, biểu đồ & lưu ý.' },
];

export interface SpineEditorProps {
  spine: Spine;
  onConfirm: (updatedSpine: Spine) => void | Promise<void>;
  loading?: boolean;
}

export default function SpineEditor({ spine, onConfirm, loading = false }: SpineEditorProps) {
  const [chapters, setChapters] = useState<Chapter[]>(spine.chapters);

  const updateChapter = (idx: number, patch: Partial<Chapter>) => {
    setChapters((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, ...patch } : c))
    );
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= chapters.length) return;
    const next = [...chapters];
    [next[idx], next[target]] = [next[target], next[idx]];
    // re-assign order
    const reordered = next.map((c, i) => ({ ...c, order: i }));
    setChapters(reordered);
  };

  const remove = (idx: number) => {
    const filtered = chapters.filter((_, i) => i !== idx);
    const reordered = filtered.map((c, i) => ({ ...c, order: i }));
    setChapters(reordered);
  };

  const addChapter = () => {
    const newId = `ch_new_${Date.now().toString(36)}`;
    const newCh: Chapter = {
      id: newId,
      title: 'Chương mới',
      learning_objectives: ['Hiểu các khái niệm cơ bản'],
      summary: 'Tóm tắt bài học',
      content_type: 'theory',
      order: chapters.length,
      page_ids: [`p_${newId}_1`],
    };
    setChapters([...chapters, newCh]);
  };

  const handleSave = () => {
    const cleaned = chapters
      .filter((c) => c.title.trim())
      .map((c, i) => ({ ...c, order: i }));
    onConfirm({ ...spine, chapters: cleaned });
  };

  return (
    <div style={{ padding: '20px', background: 'var(--bg-glass)', border: '1px solid var(--border-glass)', borderRadius: '16px', backdropFilter: 'blur(8px)' }}>
      <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px' }}>🛠 Biên tập mục lục sách (Spine Editor)</h2>
      <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginBottom: '20px' }}>
        Tùy chỉnh danh sách chương học và định hướng kiểu nội dung trước khi biên soạn.
      </p>

      <div style={{ display: 'grid', gap: '16px', marginBottom: '24px' }}>
        {chapters.map((ch, idx) => (
          <div
            key={ch.id}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: '1px solid var(--border-glass)',
              background: 'rgba(255, 255, 255, 0.02)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, minWidth: '60px', color: 'var(--accent)' }}>
                Chương {idx + 1}
              </span>
              <input
                value={ch.title}
                onChange={(e) => updateChapter(idx, { title: e.target.value })}
                placeholder="Tiêu đề chương..."
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-glass)',
                  background: 'var(--bg-glass)',
                  color: 'var(--text-main)',
                  fontSize: '14px',
                }}
              />
              <button
                onClick={() => move(idx, -1)}
                disabled={idx === 0}
                style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', opacity: idx === 0 ? 0.3 : 1 }}
                title="Di chuyển lên"
              >
                <ArrowUp size={16} />
              </button>
              <button
                onClick={() => move(idx, 1)}
                disabled={idx === chapters.length - 1}
                style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', opacity: idx === chapters.length - 1 ? 0.3 : 1 }}
                title="Di chuyển xuống"
              >
                <ArrowDown size={16} />
              </button>
              <button
                onClick={() => remove(idx)}
                style={{ background: 'none', border: 'none', color: '#ff4d4f', cursor: 'pointer' }}
                title="Xóa chương"
              >
                <Trash2 size={16} />
              </button>
            </div>

            {/* Content Type options */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-dim)', fontWeight: 500 }}>Kiểu nội dung học tập:</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {CONTENT_TYPES.map((t) => (
                  <button
                    key={t.value}
                    onClick={() => updateChapter(idx, { content_type: t.value })}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '20px',
                      fontSize: '12px',
                      border: '1px solid var(--border-glass)',
                      background: ch.content_type === t.value ? 'var(--accent)' : 'rgba(255, 255, 255, 0.05)',
                      color: ch.content_type === t.value ? 'white' : 'var(--text-main)',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                    title={t.desc}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          onClick={addChapter}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '10px 16px',
            borderRadius: '10px',
            border: '1px dashed var(--border-glass)',
            background: 'none',
            color: 'var(--text-main)',
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          <Plus size={15} /> Thêm chương mới
        </button>

        <button
          onClick={handleSave}
          disabled={loading || chapters.length === 0}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '10px 20px',
            borderRadius: '10px',
            background: 'var(--accent)',
            border: 'none',
            color: 'white',
            fontWeight: 600,
            fontSize: '14px',
            cursor: 'pointer',
            opacity: loading || chapters.length === 0 ? 0.5 : 1,
          }}
        >
          {loading ? 'Đang lưu mục lục...' : <><Check size={16} /> Xác nhận & Biên dịch</>}
        </button>
      </div>
    </div>
  );
}
