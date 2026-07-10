'use client';

import React from 'react';
import { CheckCircle2, Circle, BookOpen, AlertCircle } from 'lucide-react';
import type {
  DeepSolveResult,
  PipelineStep,
  Citation,
} from '@/services/deep-solve.service';
import MarkdownRenderer from '@/components/chat/MarkdownRenderer';

interface StepMeta {
  key: 'plan' | 'investigate' | 'solve' | 'verify';
  label: string;
  icon: string;
}

const STEP_ORDER: StepMeta[] = [
  { key: 'plan', label: 'Lập kế hoạch', icon: '📝' },
  { key: 'investigate', label: 'Điều tra', icon: '🔍' },
  { key: 'solve', label: 'Giải quyết', icon: '💡' },
  { key: 'verify', label: 'Xác minh', icon: '✅' },
];

interface DeepSolveFlowProps {
  /** The accumulated result; steps appear as they complete. */
  result: Partial<DeepSolveResult> | null;
  /** Index of the step currently in progress, or -1 when idle/done. */
  activeStep: number;
}

/**
 * Renders the Deep Solve 4-step cycle (Plan -> Investigate -> Solve -> Verify)
 * with each step's citations, reusing the app's existing glass/containers.
 */
export default function DeepSolveFlow({ result, activeStep }: DeepSolveFlowProps) {
  return (
    <div
      className="glass"
      style={{
        width: '100%',
        padding: '16px 18px',
        borderRadius: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '18px' }}>🧩</span>
        <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
          Deep Solve — Quy trình giải bài đa tác nhân
        </span>
      </div>

      {/* Step progress tracker */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
        {STEP_ORDER.map((meta, idx) => {
          const done = result?.[meta.key] != null;
          const isActive = activeStep === idx;
          return (
            <React.Fragment key={meta.key}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 10px',
                  borderRadius: '10px',
                  background: done || isActive ? 'rgba(59,130,246,0.12)' : 'transparent',
                  color: done ? 'var(--accent)' : isActive ? 'var(--text-main)' : 'var(--text-dim)',
                  fontSize: '12px',
                  fontWeight: 600,
                  border: '1px solid',
                  borderColor: done || isActive ? 'var(--accent)' : 'var(--border-glass)',
                }}
              >
                {done ? (
                  <CheckCircle2 size={14} color="#10b981" />
                ) : isActive ? (
                  <span
                    className="pulse"
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: 'var(--accent)',
                      display: 'inline-block',
                    }}
                  />
                ) : (
                  <Circle size={14} />
                )}
                <span>{meta.icon}</span>
                {meta.label}
              </div>
              {idx < STEP_ORDER.length - 1 && (
                <span style={{ color: 'var(--text-dim)', fontSize: '12px' }}>→</span>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Step detail cards */}
      {STEP_ORDER.map((meta) => {
        const step = result?.[meta.key] as PipelineStep | undefined;
        if (!step) return null;
        return (
          <StepCard key={meta.key} meta={meta} step={step} />
        );
      })}
    </div>
  );
}

function StepCard({ meta, step }: { meta: StepMeta; step: PipelineStep }) {
  const [showSources, setShowSources] = React.useState(false);

  return (
    <div
      style={{
        borderLeft: '3px solid var(--accent)',
        padding: '10px 14px',
        background: 'rgba(255,255,255,0.02)',
        borderRadius: '0 12px 12px 0',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
        <span style={{ fontSize: '16px' }}>{meta.icon}</span>
        <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)' }}>
          {meta.label}
        </span>
        <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{step.status}</span>
      </div>

      {/* Verify-specific badge */}
      {step.step === 'verify' && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '11px',
            fontWeight: 600,
            padding: '4px 8px',
            borderRadius: '8px',
            marginBottom: '6px',
            background: (step as any).passed ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
            color: (step as any).passed ? '#10b981' : '#ef4444',
          }}
        >
          {(step as any).passed ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
          {(step as any).passed ? 'Xác minh thành công' : 'Chưa xác minh'} · Độ tin cậy:{' '}
          {Math.round((step as any).confidence * 100)}%
        </div>
      )}

      <div style={{ fontSize: '14px', lineHeight: 1.6, color: 'var(--text-main)' }}>
        <MarkdownRenderer content={step.content} />
      </div>

      {/* Citations per SKILL.md rule 2 */}
      {step.sources && step.sources.length > 0 && (
        <div style={{ marginTop: '8px' }}>
          <button
            onClick={() => setShowSources((v) => !v)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'transparent',
              border: 'none',
              color: 'var(--accent)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              padding: '2px 0',
            }}
          >
            <BookOpen size={13} />
            {showSources ? 'Ẩn nguồn trích dẫn' : `Nguồn trích dẫn (${step.sources.length})`}
          </button>
          {showSources && (
            <ul
              style={{
                listStyle: 'none',
                margin: '6px 0 0',
                padding: '8px 10px',
                background: 'rgba(255,255,255,0.03)',
                borderRadius: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              {step.sources.map((c: Citation, i) => (
                <li
                  key={`${c.id}-${i}`}
                  style={{ fontSize: '12px', color: 'var(--text-dim)', lineHeight: 1.4 }}
                >
                  <span style={{ color: 'var(--accent)' }}>[{i + 1}]</span> {c.title}
                  {c.snippet ? (
                    <span style={{ fontStyle: 'italic' }}> — “{c.snippet.slice(0, 120)}…”</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
