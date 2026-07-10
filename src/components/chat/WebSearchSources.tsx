'use client';

import React from 'react';

export interface WebSearchSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface WebSearchState {
  query: string;
  status: 'loading' | 'done' | 'error';
  results: WebSearchSource[];
  contentsCount?: number;
}

export default function WebSearchSources({ state }: { state: WebSearchState }) {
  if (!state) return null;

  return (
    <>
      <style>{`@keyframes ws-pulse {0%,100%{opacity:.4}50%{opacity:1}}`}</style>
    <div
      style={{
        marginBottom: 8,
        padding: '8px 12px',
        borderRadius: 10,
        background: 'rgba(0,0,0,0.04)',
        border: '1px solid rgba(0,0,0,0.06)',
        fontSize: 13,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted, #666)', marginBottom: 6 }}>
        <span aria-hidden>🔍</span>
        <span style={{ fontWeight: 600 }}>Tra cứu web:</span>
        <span style={{ fontStyle: 'italic' }}>“{state.query}”</span>
        {state.status === 'loading' && <span style={{ marginLeft: 'auto' }}>Đang tìm…</span>}
        {state.status === 'done' && (
          <span style={{ marginLeft: 'auto' }}>{state.results.length} nguồn</span>
        )}
        {state.status === 'error' && <span style={{ marginLeft: 'auto', color: '#c0392b' }}>Lỗi</span>}
      </div>

      {state.status === 'loading' && (
        <div style={{ display: 'flex', gap: 6 }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                height: 10,
                flex: 1,
                borderRadius: 4,
                background: 'rgba(0,0,0,0.08)',
                animation: 'ws-pulse 1s ease-in-out infinite',
                animationDelay: `${i * 0.15}s`,
              }}
            />
          ))}
        </div>
      )}

      {state.status === 'done' && state.results.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {state.results.slice(0, 5).map((r, i) => (
            <li key={i} style={{ lineHeight: 1.4 }}>
              <a
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--link, #2563eb)', textDecoration: 'none', fontWeight: 500 }}
                onClick={(e) => e.stopPropagation()}
              >
                {r.title || r.url}
              </a>
            </li>
          ))}
        </ul>
      )}

      {state.status === 'done' && state.results.length === 0 && (
        <div style={{ color: 'var(--text-muted, #666)' }}>Không tìm thấy kết quả phù hợp.</div>
      )}
    </div>
    </>
  );
}
