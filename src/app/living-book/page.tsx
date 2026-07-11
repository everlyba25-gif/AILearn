'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface BookPreview {
  id: string;
  title: string;
  description: string;
  status: string;
  updated_at: string;
}

export default function LivingBookLibrary() {
  const router = useRouter();
  const [books, setBooks] = useState<BookPreview[]>([]);
  const [loading, setLoading] = useState(true);
  const [intent, setIntent] = useState('');
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/living-book');
      if (res.ok) {
        const data = await res.json();
        setBooks(data.books ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async () => {
    if (!intent.trim() || creating) return;
    setCreating(true);
    try {
      const res = await fetch('/api/living-book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent: intent.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        router.push(`/living-book/${data.book.id}`);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: '24px' }}>
      <h1 style={{ fontSize: '26px', fontWeight: 800, marginBottom: '4px' }}>📖 Sách Tương tác</h1>
      <p style={{ color: 'var(--text-dim)', marginBottom: '20px' }}>
        Tạo sách tương tác từ ý định học tập của bạn — đa tác tử biên soạn thành sách có chat riêng từng trang.
      </p>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
        <input
          value={intent}
          onChange={(e) => setIntent(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
          placeholder="Ví dụ: Học Python từ cơ bản đến hàm"
          style={{
            flex: 1,
            padding: '12px 14px',
            borderRadius: '12px',
            border: '1px solid var(--border-glass)',
            background: 'var(--bg-glass)',
            color: 'var(--text-main)',
            fontSize: '14px',
          }}
        />
        <button
          onClick={handleCreate}
          disabled={creating || !intent.trim()}
          style={{
            padding: '12px 18px',
            borderRadius: '12px',
            background: 'var(--accent)',
            border: 'none',
            color: 'white',
            fontWeight: 600,
            opacity: creating || !intent.trim() ? 0.5 : 1,
          }}
        >
          {creating ? 'Đang tạo…' : 'Tạo sách'}
        </button>
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-dim)' }}>Đang tải…</p>
      ) : books.length === 0 ? (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)', border: '1px dashed var(--border-glass)', borderRadius: '12px' }}>
          Chưa có sách nào. Hãy nhập ý định ở trên để tạo sách đầu tiên!
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '12px' }}>
          {books.map((b) => (
            <Link
              key={b.id}
              href={`/living-book/${b.id}`}
              style={{
                display: 'block',
                padding: '16px',
                borderRadius: '14px',
                background: 'var(--bg-glass)',
                border: '1px solid var(--border-glass)',
                textDecoration: 'none',
                color: 'var(--text-main)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '16px' }}>{b.title}</strong>
                <span style={{ fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase' }}>{b.status}</span>
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: '6px 0 0' }}>{b.description || 'Không có mô tả.'}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
