'use client';

import React, { useState } from 'react';
import { Sparkles, HelpCircle, Code, Clock, Layers, ArrowRight } from 'lucide-react';
import MarkdownRenderer from '@/components/chat/MarkdownRenderer';
import MermaidRenderer from '@/components/chat/MermaidRenderer';
import { Block, BlockType } from '@/types/book.types';

interface BlockRendererProps {
  block: Block;
}

export default function BlockRenderer({ block }: BlockRendererProps) {
  const [flippedCardIndex, setFlippedCardIndex] = useState<Record<number, boolean>>({});
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [showExplanation, setShowExplanation] = useState<Record<number, boolean>>({});

  const handleFlip = (idx: number) => {
    setFlippedCardIndex((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleSelectAnswer = (qIdx: number, opt: string) => {
    if (selectedAnswers[qIdx]) return; // locked after select
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: opt }));
    setShowExplanation((prev) => ({ ...prev, [qIdx]: true }));
  };

  if (!block || !block.payload) return null;

  switch (block.type) {
    case BlockType.TEXT:
      return (
        <div style={{ marginBottom: '24px' }}>
          {block.title && (
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '12px' }}>
              {block.title}
            </h3>
          )}
          <MarkdownRenderer content={block.payload.content || ''} />
        </div>
      );

    case BlockType.CALLOUT:
      return (
        <div
          style={{
            background: 'rgba(124, 77, 255, 0.05)',
            borderLeft: '4px solid var(--accent)',
            padding: '16px',
            borderRadius: '0 var(--radius-md) var(--radius-md) 0',
            marginBottom: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent)', fontWeight: 700 }}>
            <Sparkles size={16} />
            <span>{block.title || 'Ý chính'}</span>
          </div>
          <MarkdownRenderer content={block.payload.content || ''} />
        </div>
      );

    case BlockType.CODE:
      return (
        <div style={{ marginBottom: '24px' }}>
          <div
            style={{
              background: '#1e1e1e',
              borderRadius: 'var(--radius-lg)',
              overflow: 'hidden',
              border: '1px solid var(--border-glass)',
            }}
          >
            <div
              style={{
                background: 'rgba(255,255,255,0.05)',
                padding: '8px 16px',
                fontSize: '12px',
                color: 'var(--text-dim)',
                fontFamily: 'monospace',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                borderBottom: '1px solid rgba(255,255,255,0.05)',
              }}
            >
              <Code size={14} />
              <span>{block.payload.language || 'code'}</span>
            </div>
            <pre style={{ margin: 0, padding: '16px', overflowX: 'auto', fontSize: '13px', color: '#d4d4d4' }}>
              <code>{block.payload.code}</code>
            </pre>
          </div>
          {block.payload.description && (
            <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '6px', fontStyle: 'italic' }}>
              {block.payload.description}
            </p>
          )}
        </div>
      );

    case BlockType.FLASH_CARDS:
      const cards = block.payload.cards || [];
      return (
        <div style={{ marginBottom: '24px' }}>
          <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={16} color="var(--accent)" />
            <span>{block.title || 'Thẻ ôn tập nhanh'}</span>
          </h4>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
              gap: '12px',
            }}
          >
            {cards.map((card: any, idx: number) => {
              const isFlipped = !!flippedCardIndex[idx];
              return (
                <div
                  key={idx}
                  onClick={() => handleFlip(idx)}
                  style={{
                    height: '140px',
                    perspective: '1000px',
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '100%',
                      transition: 'transform 0.6s',
                      transformStyle: 'preserve-3d',
                      transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                    }}
                  >
                    {/* Front */}
                    <div
                      style={{
                        position: 'absolute',
                        width: '100%',
                        height: '100%',
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        background: 'var(--bg-glass)',
                        border: '1px solid var(--border-glass)',
                        borderRadius: 'var(--radius-md)',
                        padding: '16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        fontSize: '13px',
                        fontWeight: 600,
                        color: 'var(--text-main)',
                      }}
                    >
                      {card.front}
                    </div>
                    {/* Back */}
                    <div
                      style={{
                        position: 'absolute',
                        width: '100%',
                        height: '100%',
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg)',
                        background: 'var(--accent)',
                        borderRadius: 'var(--radius-md)',
                        padding: '16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        fontSize: '13px',
                        color: 'white',
                        overflowY: 'auto',
                      }}
                    >
                      {card.back}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );

    case BlockType.QUIZ:
      const questions = block.payload.questions || [];
      return (
        <div style={{ marginBottom: '24px' }}>
          <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <HelpCircle size={16} color="var(--accent)" />
            <span>{block.title || 'Câu hỏi trắc nghiệm'}</span>
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {questions.map((q: any, qIdx: number) => {
              const selected = selectedAnswers[qIdx];
              const showExp = showExplanation[qIdx];
              return (
                <div
                  key={qIdx}
                  style={{
                    background: 'var(--bg-glass)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '16px',
                  }}
                >
                  <p style={{ fontWeight: 600, fontSize: '14px', marginBottom: '12px', color: 'var(--text-main)' }}>
                    {qIdx + 1}. {q.question}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {q.options?.map((opt: string, optIdx: number) => {
                      const isCorrectOpt = opt === q.answer;
                      const isSelectedOpt = opt === selected;
                      let bg = 'rgba(0,0,0,0.02)';
                      let border = '1px solid var(--border-glass)';
                      let color = 'var(--text-main)';

                      if (selected) {
                        if (isCorrectOpt) {
                          bg = 'rgba(34, 197, 94, 0.1)';
                          border = '1px solid #22c55e';
                          color = '#16a34a';
                        } else if (isSelectedOpt) {
                          bg = 'rgba(239, 68, 68, 0.1)';
                          border = '1px solid #ef4444';
                          color = '#dc2626';
                        }
                      }

                      return (
                        <button
                          key={optIdx}
                          onClick={() => handleSelectAnswer(qIdx, opt)}
                          disabled={!!selected}
                          style={{
                            background: bg,
                            border: border,
                            color: color,
                            padding: '10px 14px',
                            borderRadius: 'var(--radius-md)',
                            fontSize: '13px',
                            textAlign: 'left',
                            cursor: selected ? 'default' : 'pointer',
                            transition: 'all 0.2s',
                          }}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>

                  {showExp && (
                    <div
                      style={{
                        marginTop: '12px',
                        padding: '12px',
                        background: 'rgba(0,0,0,0.02)',
                        borderTop: '1px dashed var(--border-glass)',
                        fontSize: '13px',
                        color: 'var(--text-dim)',
                        borderRadius: '0 0 var(--radius-md) var(--radius-md)',
                      }}
                    >
                      <strong>Giải thích:</strong> {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );

    case BlockType.TIMELINE:
      const events = block.payload.events || [];
      return (
        <div style={{ marginBottom: '24px' }}>
          <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={16} color="var(--accent)" />
            <span>{block.title || 'Dòng thời gian'}</span>
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0px', paddingLeft: '12px', borderLeft: '2px solid var(--accent)' }}>
            {events.map((e: any, idx: number) => (
              <div key={idx} style={{ position: 'relative', paddingBottom: '20px', paddingLeft: '20px' }}>
                {/* Dot */}
                <div
                  style={{
                    position: 'absolute',
                    left: '-27px',
                    top: '4px',
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    background: 'var(--accent)',
                    border: '3px solid white',
                  }}
                />
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: 'white',
                    background: 'var(--accent)',
                    padding: '2px 8px',
                    borderRadius: '999px',
                  }}
                >
                  {e.time}
                </span>
                <h5 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', margin: '8px 0 4px' }}>
                  {e.title}
                </h5>
                <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: 0 }}>{e.description}</p>
              </div>
            ))}
          </div>
        </div>
      );

    case BlockType.CONCEPT_GRAPH:
      return (
        <div style={{ marginBottom: '24px', textAlign: 'center' }}>
          {block.payload.code?.content && (
            <MermaidRenderer chart={block.payload.code.content} />
          )}
        </div>
      );

    default:
      return null;
  }
}
