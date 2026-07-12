'use client';

import React from 'react';
import MarkdownRenderer from '@/components/chat/MarkdownRenderer';
import MermaidRenderer from '@/components/chat/MermaidRenderer';
import type { BookBlock } from '@/services/living-book/book.models';

/** Render a single interactive block by its type. */
export default function BlockRenderer({ block }: { block: BookBlock }) {
  const { type, payload, params } = block;
  const bridgeText = payload?.bridge_text as string | undefined;

  const renderContent = () => {
    switch (type) {
      case 'SECTION':
        return (
          <h2 style={{ fontSize: '22px', fontWeight: 700, margin: '24px 0 12px' }}>
            {String(params.title ?? '')}
          </h2>
        );

      case 'TEXT':
        return (
          <div style={{ fontSize: '15px', lineHeight: 1.7, color: 'var(--text-main)' }}>
            <MarkdownRenderer content={String((payload.markdown as string) ?? params.markdown ?? '')} />
          </div>
        );

      case 'CALLOUT': {
        const kind = String(params.kind ?? 'tip');
        const colors: Record<string, string> = {
          info: '#3b82f6',
          tip: '#10b981',
          warning: '#f59e0b',
        };
        const color = colors[kind] ?? colors.tip;
        return (
          <div
            style={{
              borderLeft: `4px solid ${color}`,
              background: 'var(--bg-glass)',
              padding: '12px 16px',
              borderRadius: '8px',
              margin: '12px 0',
              fontSize: '14px',
              color: 'var(--text-main)',
            }}
          >
            <strong style={{ color }}>{kind.toUpperCase()}: </strong>
            {String(params.text ?? '')}
          </div>
        );
      }

      case 'CODE':
        return (
          <pre
            style={{
              background: '#0f172a',
              color: '#e2e8f0',
              padding: '14px 16px',
              borderRadius: '10px',
              overflowX: 'auto',
              fontSize: '13px',
            }}
          >
            <code>{String(params.code ?? payload.code ?? '')}</code>
          </pre>
        );

      case 'CONCEPT_GRAPH':
        return <MermaidRenderer chart={String(params.chart ?? payload.chart ?? '')} />;

      case 'FLASH_CARD': {
        const front = String(params.front ?? '');
        const back = String(params.back ?? payload.back ?? '');
        return (
          <details style={{ border: '1px solid var(--border-glass)', borderRadius: '10px', padding: '12px 16px', margin: '12px 0' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{front || 'Thẻ ghi nhớ'}</summary>
            <div style={{ marginTop: '8px', color: 'var(--text-main)' }}>
              <MarkdownRenderer content={back} />
            </div>
          </details>
        );
      }

      case 'QUIZ': {
        const question = String(params.question ?? '');
        const options = (params.options as string[]) ?? [];
        return (
          <div style={{ border: '1px solid var(--border-glass)', borderRadius: '10px', padding: '14px', margin: '12px 0' }}>
            <p style={{ fontWeight: 600, marginBottom: '8px' }}>{question}</p>
            {options.map((o, i) => (
              <div key={i} style={{ padding: '6px 0', color: 'var(--text-main)' }}>• {o}</div>
            ))}
          </div>
        );
      }

      case 'TIMELINE': {
        const events = (params.events as Array<{ time: string; label: string }>) ?? [];
        return (
          <ol style={{ margin: '12px 0', paddingLeft: '20px', color: 'var(--text-main)' }}>
            {events.map((e, i) => (
              <li key={i} style={{ marginBottom: '6px' }}>
                <strong>{e.time}</strong> — {e.label}
              </li>
            ))}
          </ol>
        );
      }

      case 'USER_NOTE':
        return (
          <div style={{ background: 'rgba(124,77,255,0.06)', border: '1px dashed var(--accent)', borderRadius: '10px', padding: '12px', margin: '12px 0', fontStyle: 'italic', color: 'var(--text-main)' }}>
            📝 {String(params.note ?? '')}
          </div>
        );

      case 'PLACEHOLDER':
        return (
          <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-dim)', border: '1px dashed var(--border-glass)', borderRadius: '10px', margin: '12px 0' }}>
            ⏳ Đang biên soạn nội dung…
          </div>
        );

      case 'DEEP_DIVE':
      case 'ANIMATION':
      case 'INTERACTIVE_DEMO':
      case 'FIGURE':
        return (
          <div style={{ padding: '16px', border: '1px solid var(--border-glass)', borderRadius: '10px', color: 'var(--text-dim)', margin: '12px 0' }}>
            {type} — {String(params.caption ?? 'Nội dung đang được bổ sung.')}
          </div>
        );

      default:
        return (
          <div style={{ color: 'var(--text-dim)' }}>Khối không xác định: {type}</div>
        );
    }
  };

  return (
    <div style={{ margin: '20px 0' }}>
      {bridgeText && (
        <p
          style={{
            fontSize: '13px',
            fontStyle: 'italic',
            color: 'var(--text-dim)',
            lineHeight: 1.5,
            marginBottom: '10px',
            opacity: 0.85,
            paddingLeft: '4px',
            borderLeft: '2px solid rgba(255, 255, 255, 0.1)',
          }}
        >
          {bridgeText}
        </p>
      )}
      {renderContent()}
    </div>
  );
}
