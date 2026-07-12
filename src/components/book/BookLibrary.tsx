'use client';

import React, { useState, useEffect } from 'react';
import { Book, BookProposal, Spine, BookStatus } from '@/types/book.types';
import { Plus, BookOpen, Loader2, Trash2, ArrowLeft, ArrowRight, Settings, Check } from 'lucide-react';
import MermaidRenderer from '@/components/chat/MermaidRenderer';

interface BookLibraryProps {
  onSelectBook: (id: string) => void;
}

export default function BookLibrary({ onSelectBook }: BookLibraryProps) {
  const [books, setBooks] = useState<Book[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [view, setView] = useState<'list' | 'create' | 'proposal' | 'spine'>('list');

  // Input states
  const [userIntent, setUserIntent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [currentBook, setCurrentBook] = useState<Book | null>(null);

  // Proposal states (editable)
  const [proposal, setProposal] = useState<BookProposal | null>(null);

  // Spine states
  const [spine, setSpine] = useState<Spine | null>(null);

  useEffect(() => {
    fetchBooks();
  }, []);

  const fetchBooks = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/books');
      if (res.ok) {
        const data = await res.json();
        setBooks(data.books || []);
      }
    } catch (err) {
      console.error('Failed to load books:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartCreate = () => {
    setUserIntent('');
    setView('create');
  };

  const handleCreateProposal = async () => {
    if (!userIntent.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIntent }),
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentBook(data.book);
        setProposal(data.proposal);
        setView('proposal');
      }
    } catch (err) {
      console.error('Failed to create proposal:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmProposal = async () => {
    if (!currentBook || !proposal || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/books/${currentBook.id}/confirm-proposal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposal }),
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentBook(data.book);
        setSpine(data.spine);
        setView('spine');
      }
    } catch (err) {
      console.error('Failed to confirm proposal:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSpine = async () => {
    if (!currentBook || !spine || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/books/${currentBook.id}/confirm-spine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spine }),
      });
      if (res.ok) {
        const data = await res.json();
        onSelectBook(currentBook.id);
      }
    } catch (err) {
      console.error('Failed to confirm spine:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBook = async (e: React.MouseEvent, bookId: string) => {
    e.stopPropagation();
    if (!confirm('Bạn có chắc chắn muốn xóa cuốn sách này?')) return;
    try {
      const res = await fetch(`/api/books/${bookId}`, { method: 'DELETE' });
      if (res.ok) {
        setBooks((prev) => prev.filter((b) => b.id !== bookId));
      }
    } catch (err) {
      console.error('Failed to delete book:', err);
    }
  };

  // Convert Spine graph to mermaid diagram string
  const getMermaidGraph = () => {
    if (!spine || !spine.concept_graph) return '';
    const nodes = spine.concept_graph.nodes || [];
    const edges = spine.concept_graph.edges || [];
    let code = 'flowchart TD\n';
    nodes.forEach((n) => {
      code += `  ${n.id}["${n.label}"]\n`;
    });
    edges.forEach((e) => {
      code += `  ${e.src} --> ${e.dst}\n`;
    });
    return code;
  };

  if (isLoading) {
    return (
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', height: '300px' }}>
        <Loader2 className="spin" size={32} style={{ animation: 'spin 1s linear infinite', color: 'var(--accent)' }} />
      </div>
    );
  }

  if (view === 'create') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '20px', maxWidth: '600px', margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button onClick={() => setView('list')} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
            <ArrowLeft size={20} />
          </button>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>Tạo Sách Tương Tác Mới</h2>
        </div>

        <p style={{ fontSize: '14px', color: 'var(--text-dim)', margin: 0 }}>
          Nhập chủ đề hoặc tài liệu bạn muốn học. Hệ thống sẽ tự động đề xuất đề cương chi tiết cùng các khái niệm chính.
        </p>

        <textarea
          value={userIntent}
          onChange={(e) => setUserIntent(e.target.value)}
          placeholder="Ví dụ: Tôi muốn học cấu trúc dữ liệu Giải thuật, tập trung vào Cây nhị phân và Cây AVL..."
          style={{
            width: '100%',
            height: '150px',
            padding: '12px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-glass)',
            background: 'var(--bg-glass)',
            color: 'var(--text-main)',
            fontSize: '14px',
            outline: 'none',
            resize: 'none',
          }}
        />

        <button
          onClick={handleCreateProposal}
          disabled={submitting || !userIntent.trim()}
          style={{
            background: 'var(--accent)',
            color: 'white',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '12px',
            fontSize: '15px',
            fontWeight: 600,
            cursor: submitting ? 'default' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          {submitting ? (
            <Loader2 className="spin" size={18} style={{ animation: 'spin 1s linear infinite' }} />
          ) : (
            <span>Tạo Đề xuất Sách</span>
          )}
        </button>
      </div>
    );
  }

  if (view === 'proposal' && proposal) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '20px', maxWidth: '600px', margin: '0 auto', width: '100%' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>Bước 1: Đề xuất cấu trúc cuốn sách</h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', display: 'block', marginBottom: '4px' }}>Tiêu đề Sách</label>
            <input
              type="text"
              value={proposal.title}
              onChange={(e) => setProposal({ ...proposal, title: e.target.value })}
              style={{
                width: '100%',
                padding: '10px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-glass)',
                background: 'var(--bg-glass)',
                color: 'var(--text-main)',
                fontSize: '14px',
              }}
            />
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', display: 'block', marginBottom: '4px' }}>Mô tả ngắn</label>
            <textarea
              value={proposal.description}
              onChange={(e) => setProposal({ ...proposal, description: e.target.value })}
              style={{
                width: '100%',
                height: '80px',
                padding: '10px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-glass)',
                background: 'var(--bg-glass)',
                color: 'var(--text-main)',
                fontSize: '14px',
                resize: 'none',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', display: 'block', marginBottom: '4px' }}>Mức độ kiến thức</label>
              <select
                value={proposal.target_level}
                onChange={(e) => setProposal({ ...proposal, target_level: e.target.value })}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-glass)',
                  background: 'var(--bg-glass)',
                  color: 'var(--text-main)',
                  fontSize: '14px',
                }}
              >
                <option value="introductory">Cơ bản (Introductory)</option>
                <option value="intermediate">Trung cấp (Intermediate)</option>
                <option value="advanced">Nâng cao (Advanced)</option>
                <option value="mixed">Hỗn hợp (Mixed)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', display: 'block', marginBottom: '4px' }}>Số chương dự kiến (3-8)</label>
              <input
                type="number"
                min={3}
                max={8}
                value={proposal.estimated_chapters}
                onChange={(e) => setProposal({ ...proposal, estimated_chapters: parseInt(e.target.value) || 4 })}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-glass)',
                  background: 'var(--bg-glass)',
                  color: 'var(--text-main)',
                  fontSize: '14px',
                }}
              />
            </div>
          </div>
        </div>

        <button
          onClick={handleConfirmProposal}
          disabled={submitting}
          style={{
            background: 'var(--accent)',
            color: 'white',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '12px',
            fontSize: '15px',
            fontWeight: 600,
            cursor: submitting ? 'default' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            marginTop: '10px',
          }}
        >
          {submitting ? (
            <Loader2 className="spin" size={18} style={{ animation: 'spin 1s linear infinite' }} />
          ) : (
            <>
              <span>Xác nhận & Dựng mục lục</span>
              <ArrowRight size={18} />
            </>
          )}
        </button>
      </div>
    );
  }

  if (view === 'spine' && spine) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '20px', maxWidth: '700px', margin: '0 auto', width: '100%' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>Bước 2: Phác thảo đề cương & Bản đồ Khái niệm</h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--accent)', margin: 0 }}>Sơ đồ khái niệm cuốn sách</h3>
          <div style={{ background: 'var(--bg-glass)', padding: '16px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-glass)' }}>
            <MermaidRenderer chart={getMermaidGraph()} />
          </div>

          <h3 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--accent)', margin: '10px 0 0' }}>Mục lục dự kiến</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {spine.chapters?.map((ch, idx) => (
              <div
                key={ch.id}
                style={{
                  background: 'var(--bg-glass)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 16px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-main)' }}>
                    Chương {idx + 1}: {ch.title}
                  </span>
                  <span style={{ fontSize: '11px', textTransform: 'capitalize', color: 'var(--accent)', fontWeight: 600 }}>
                    {ch.content_type}
                  </span>
                </div>
                <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: '6px 0' }}>{ch.summary}</p>
                {ch.learning_objectives?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                    {ch.learning_objectives.map((obj, oIdx) => (
                      <span
                        key={oIdx}
                        style={{
                          fontSize: '11px',
                          background: 'rgba(0,0,0,0.03)',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          color: 'var(--text-dim)',
                        }}
                      >
                        ✓ {obj}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={handleConfirmSpine}
          disabled={submitting}
          style={{
            background: 'var(--accent)',
            color: 'white',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '12px',
            fontSize: '15px',
            fontWeight: 600,
            cursor: submitting ? 'default' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            marginTop: '10px',
          }}
        >
          {submitting ? (
            <Loader2 className="spin" size={18} style={{ animation: 'spin 1s linear infinite' }} />
          ) : (
            <>
              <span>Bắt đầu Biên soạn Sách</span>
              <BookOpen size={18} />
            </>
          )}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>Tủ Sách Tương Tác (Living Books)</h2>
        <button
          onClick={handleStartCreate}
          style={{
            background: 'var(--accent)',
            color: 'white',
            border: 'none',
            borderRadius: '9999px',
            padding: '8px 14px',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <Plus size={14} />
          <span>Tạo sách tương tác</span>
        </button>
      </div>

      {books.length === 0 ? (
        <div
          style={{
            padding: '40px 20px',
            border: '1px dashed var(--border-glass)',
            borderRadius: 'var(--radius-lg)',
            textAlign: 'center',
            color: 'var(--text-dim)',
            fontSize: '14px',
          }}
        >
          Bạn chưa tạo cuốn sách tương tác nào. Nhấn &quot;Tạo sách tương tác&quot; để thiết kế một bài học giáo trình sinh động từ AI!
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
          {books.map((book) => (
            <div
              key={book.id}
              onClick={() => onSelectBook(book.id)}
              style={{
                background: 'var(--bg-glass)',
                border: '1px solid var(--border-glass)',
                borderRadius: 'var(--radius-lg)',
                padding: '16px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                height: '160px',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = '0 8px 30px rgba(0,0,0,0.05)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = 'none';
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px', lineClamp: 2, WebkitLineClamp: 2, display: '-webkit-box', WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {book.title}
                  </h3>
                  <button
                    onClick={(e) => handleDeleteBook(e, book.id)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '2px' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: 0, lineClamp: 2, WebkitLineClamp: 2, display: '-webkit-box', WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {book.description}
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                <span
                  style={{
                    fontSize: '11px',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    fontWeight: 600,
                    background: book.status === BookStatus.READY ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                    color: book.status === BookStatus.READY ? '#16a34a' : '#dc2626',
                  }}
                >
                  {book.status}
                </span>
                <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{book.chapter_count} chương</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
