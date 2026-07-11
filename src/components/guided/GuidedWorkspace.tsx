'use client';

import React, { useState } from 'react';
import { Sparkles, Loader2, BookOpen, Layers } from 'lucide-react';
import { aiService, GuidedAnalysis } from '@/services/ai.service';
import GuidedCard from '@/components/guided/GuidedCard';
import GuidedDocumentInput from '@/components/guided/GuidedDocumentInput';
import BookLibrary from '@/components/book/BookLibrary';
import BookReader from '@/components/book/BookReader';

interface GuidedWorkspaceProps {
  soulId?: string;
  compact?: boolean;
}

export default function GuidedWorkspace({ soulId, compact = false }: GuidedWorkspaceProps) {
  const [mode, setMode] = useState<'books' | 'classic'>('books');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);

  // Classic mode states
  const [text, setText] = useState('');
  const [analysis, setAnalysis] = useState<GuidedAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeSoul = soulId || 'deepthink';

  const handleAnalyze = async () => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await aiService.analyzeDocument({ text: trimmed });
      setAnalysis(result);
    } catch (err: any) {
      console.error('Analyze error:', err);
      setError('Không thể phân tích tài liệu. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="scroll-area"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? '12px' : '16px',
        padding: compact ? '16px' : '16px 32px 32px 32px',
        flex: 1,
        width: '100%',
        maxWidth: '100%',
        margin: '0 auto',
        minHeight: 0,
      }}
    >
      {/* Mode Selector Tabs (only visible when not deep inside a book reader) */}
      {!selectedBookId && (
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-glass)',
            paddingBottom: '4px',
            gap: '16px',
          }}
        >
          <button
            onClick={() => setMode('books')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'none',
              border: 'none',
              borderBottom: mode === 'books' ? '2px solid var(--accent)' : '2px solid transparent',
              color: mode === 'books' ? 'var(--accent)' : 'var(--text-dim)',
              padding: '8px 4px',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <BookOpen size={16} />
            <span>Sách Tương Tác (Living Books)</span>
          </button>
          <button
            onClick={() => setMode('classic')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'none',
              border: 'none',
              borderBottom: mode === 'classic' ? '2px solid var(--accent)' : '2px solid transparent',
              color: mode === 'classic' ? 'var(--accent)' : 'var(--text-dim)',
              padding: '8px 4px',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <Layers size={16} />
            <span>Thẻ Học Tập Cổ Điển</span>
          </button>
        </div>
      )}

      {/* Mode Content */}
      {mode === 'books' ? (
        selectedBookId ? (
          <BookReader bookId={selectedBookId} onBack={() => setSelectedBookId(null)} />
        ) : (
          <BookLibrary onSelectBook={setSelectedBookId} />
        )
      ) : (
        /* Classic mode layout */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <GuidedDocumentInput value={text} onChange={setText} />

            <button
              onClick={handleAnalyze}
              disabled={isLoading || !text.trim()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                background: 'var(--accent)',
                color: 'white',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                padding: compact ? '10px 18px' : '12px 20px',
                fontSize: '15px',
                fontWeight: 600,
                boxShadow: 'var(--shadow-glow)',
                opacity: isLoading || !text.trim() ? 0.6 : 1,
                alignSelf: 'flex-start',
                cursor: 'pointer',
              }}
            >
              {isLoading ? (
                <Loader2 size={18} className="spin" style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Sparkles size={18} />
              )}
              {isLoading ? 'Đang phân tích...' : 'Phân tích'}
            </button>
            {error && <p style={{ fontSize: '13px', color: '#ef4444', margin: 0 }}>{error}</p>}
          </div>

          {analysis && (
            <>
              <div style={{ padding: '4px 2px' }}>
                <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                  {analysis.topic}
                </h2>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '4px 0 0' }}>
                  {analysis.points.length} thẻ kiến thức · Cuộn để xem tiếp
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '24px' }}>
                {analysis.points.map((point) => (
                  <GuidedCard key={point.id} point={point} soulId={activeSoul} />
                ))}
              </div>
            </>
          )}

          {!analysis && !isLoading && (
            <div
              style={{
                marginTop: '8px',
                padding: '20px',
                borderRadius: 'var(--radius-lg)',
                background: 'var(--bg-glass)',
                border: '1px solid var(--border-glass)',
                textAlign: 'center',
                color: 'var(--text-dim)',
                fontSize: '14px',
              }}
            >
              Nhấn &quot;Phân tích&quot; để chia nhỏ tài liệu thành các thẻ kiến thức dễ học. Bạn có thể soạn thảo hoặc
              chọn từ kho tài liệu.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
