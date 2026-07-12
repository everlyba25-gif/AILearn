'use client';

import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import type { CoverageResult } from '@/services/living-book/book.models';

interface BookHealthBannerProps {
  coverage: CoverageResult[];
}

export default function BookHealthBanner({ coverage }: BookHealthBannerProps) {
  const lowCoverageChapters = coverage.filter((c) => c.lowCoverage);

  if (lowCoverageChapters.length === 0) return null;

  return (
    <div
      style={{
        margin: '12px 0 20px',
        padding: '14px 16px',
        borderRadius: '12px',
        background: 'rgba(245, 158, 11, 0.08)',
        border: '1px solid rgba(245, 158, 11, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#f59e0b' }}>
        <AlertTriangle size={18} />
        <strong style={{ fontSize: '14px', fontWeight: 600 }}>Tài liệu tham khảo độ bao phủ thấp</strong>
      </div>
      <p style={{ fontSize: '13px', margin: 0, color: 'var(--text-main)', lineHeight: 1.5 }}>
        Các chương sau đây thiếu tài liệu nguồn tương thích và sẽ được soạn thảo chủ yếu dựa trên tri thức học thuật tổng quát của AI:
      </p>
      <div style={{ display: 'grid', gap: '6px', marginTop: '4px', paddingLeft: '8px' }}>
        {lowCoverageChapters.map((ch) => (
          <div key={ch.chapterId} style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
            • <strong style={{ color: 'var(--text-main)' }}>{ch.chapterTitle}</strong> (Độ bao phủ: {ch.coverageScore}%)
            {ch.missingKeywords.length > 0 && (
              <span style={{ fontStyle: 'italic', marginLeft: '6px' }}>
                (Thiếu từ khóa: {ch.missingKeywords.join(', ')})
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
