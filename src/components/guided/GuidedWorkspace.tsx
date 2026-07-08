'use client';

import React, { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { aiService, GuidedAnalysis } from '@/services/ai.service';
import GuidedCard from '@/components/guided/GuidedCard';
import GuidedDocumentInput from '@/components/guided/GuidedDocumentInput';
import { SOUL_TEMPLATES } from '@/lib/agents/templates';

interface GuidedWorkspaceProps {
  /** Optional custom header; defaults handled by parent layouts */
  soulId?: string;
  compact?: boolean;
}

export default function GuidedWorkspace({ soulId, compact = false }: GuidedWorkspaceProps) {
  const [text, setText] = useState('');
  const [analysis, setAnalysis] = useState<GuidedAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeSoul = soulId || SOUL_TEMPLATES[0].id;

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
        minHeight: 0
      }}
    >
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
            alignSelf: 'flex-start'
          }}
        >
          {isLoading ? <Loader2 size={18} className="spin" style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={18} />}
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
        <div style={{
          marginTop: '8px',
          padding: '20px',
          borderRadius: 'var(--radius-lg)',
          background: 'var(--bg-glass)',
          border: '1px solid var(--border-glass)',
          textAlign: 'center',
          color: 'var(--text-dim)',
          fontSize: '14px'
        }}>
          Nhấn "Phân tích" để chia nhỏ tài liệu thành các thẻ kiến thức dễ học. Bạn có thể soạn thảo hoặc chọn từ kho tài liệu.
        </div>
      )}
    </div>
  );
}
