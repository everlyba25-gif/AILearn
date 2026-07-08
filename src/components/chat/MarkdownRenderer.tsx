'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import MermaidRenderer from './MermaidRenderer';
import MathAnimator from '../workspace/MathAnimator';
import InteractiveQuiz from '../workspace/InteractiveQuiz';
import IntentMismatchCard from './IntentMismatchCard';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import 'katex/dist/katex.min.css';

declare global {
  interface Window {
    MathJax: any;
  }
}

interface MarkdownRendererProps {
  content: string;
  onSwitchMode?: (mode: string) => void;
}

export default function MarkdownRenderer({ content, onSwitchMode }: MarkdownRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeChunkId, setActiveChunkId] = useState<string | null>(null);
  const [chunkContent, setChunkContent] = useState<string | null>(null);
  const [chunkDocName, setChunkDocName] = useState<string | null>(null);
  const [chunkPageNum, setChunkPageNum] = useState<number | null>(null);
  const [isChunkLoading, setIsChunkLoading] = useState(false);

  // Fetch chunk details when clicked
  useEffect(() => {
    if (!activeChunkId) return;
    const fetchChunk = async () => {
      setIsChunkLoading(true);
      setChunkContent(null);
      setChunkDocName(null);
      setChunkPageNum(null);
      try {
        const res = await fetch(`/api/chunks/${activeChunkId}`);
        if (res.ok) {
          const data = await res.json();
          setChunkContent(data.content);
          setChunkDocName(data.document_name);
          setChunkPageNum(data.page_number);
        }
      } catch (err) {
        console.error('Failed to fetch chunk details:', err);
      } finally {
        setIsChunkLoading(false);
      }
    };
    fetchChunk();
  }, [activeChunkId]);

  // Trigger MathJax typesetting whenever content changes
  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    const renderMath = () => {
      if (typeof window !== 'undefined' && window.MathJax && window.MathJax.typesetPromise && containerRef.current) {
        window.MathJax.typesetPromise([containerRef.current]).catch((err: any) => 
          console.warn('MathJax typesetting failed:', err)
        );
      } else if (typeof window !== 'undefined' && window.MathJax) {
        // If MathJax exists but functions aren't ready yet, retry in 500ms
        timeoutId = setTimeout(renderMath, 500);
      }
    };

    renderMath();
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [content]);

  // Pre-process content to fix incorrect math delimiters from AI and map [Chunk id] citations
  const processedContent = useMemo(() => {
    if (!content) return '';
    let result = content
      .replace(/\\\[/g, '$$$$')
      .replace(/\\\]/g, '$$$$')
      .replace(/\\\(/g, '$')
      .replace(/\\\)/g, '$')
      .replace(/(?:\n|^)\[\s*([\s\S]*?(\\|\^|\{|\}|_|\w+\s*=)[\s\S]*?)\s*\](?:\n|$)/g, '\n$$$$$1$$$$\n')
      .replace(/(?:~~~|```)(animator|quiz|mode_suggestion)\s*({[\s\S]*?})\s*(?:~~~|```)/g, '\n```$1\n$2\n```\n');

    // Parse [Chunk 123, 456], [Chunk 123], chunk 123, Chunk:123 pattern into citations like [1](chunk:123)
    const chunkMap = new Map<string, number>();
    let citationCounter = 1;

    result = result.replace(/(?<!\()(\[?)\b[Cc]hunk:?\s*(\d+(?:\s*,\s*\d+)*)\b(\]?)/g, (match, openBracket, chunkStr, closeBracket) => {
      const ids = chunkStr.split(',').map((id: string) => id.trim()).filter(Boolean);
      return ids.map((id: string) => {
        if (!chunkMap.has(id)) {
          chunkMap.set(id, citationCounter++);
        }
        const citationNum = chunkMap.get(id);
        return `[${citationNum}](chunk:${id})`;
      }).join(', ');
    });

    return result;
  }, [content]);

  return (
    <div 
      ref={containerRef}
      className="markdown-body" 
      style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--text-main)' }}
    >
      <style>{`
        .markdown-body mjx-container { margin: 0.5em 0 !important; }
        .markdown-body h1, .markdown-body h2, .markdown-body h3 { margin-top: 12px !important; margin-bottom: 8px !important; }
      `}</style>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeRaw]}
        components={{
          code({ node, inline, className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || '');
            const lang = match ? match[1] : '';
            const codeContent = String(children).replace(/\n$/, '');

            if (!inline && (lang === 'animator' || lang === 'json' || lang === 'javascript')) {
              // Intelligent detection: If it looks like an animator config, render it as one
              if (codeContent.includes('"equations"') || codeContent.includes('"parameters"')) {
                return <MathAnimator formula={codeContent} title="Minh họa đồ thị học tập" />;
              }
            }

            if (!inline && lang === 'mermaid') {
              return <MermaidRenderer chart={codeContent} />;
            }

            if (!inline && lang === 'mode_suggestion') {
              try {
                const data = JSON.parse(codeContent);
                return <IntentMismatchCard 
                  suggestedMode={data.suggestedMode} 
                  reason={data.reason} 
                  onSwitch={(mode) => onSwitchMode?.(mode)} 
                />;
              } catch (e) {
                return null;
              }
            }

            if (!inline && lang === 'quiz') {
              try {
                const quizData = JSON.parse(codeContent);
                return <InteractiveQuiz quizData={quizData} />;
              } catch (e) {
                return (
                  <pre className={className} {...props}>
                    <code>{children}</code>
                  </pre>
                );
              }
            }

            return !inline && match ? (
              <div style={{ borderRadius: '12px', overflow: 'hidden', margin: '16px 0' }}>
                <SyntaxHighlighter
                  style={vscDarkPlus}
                  language={lang}
                  PreTag="div"
                  {...props}
                >
                  {codeContent}
                </SyntaxHighlighter>
              </div>
            ) : (
              <code style={{ background: 'rgba(0,0,0,0.06)', padding: '2px 6px', borderRadius: '4px', fontSize: '14px' }} {...props}>
                {children}
              </code>
            );
          },
          table({ children }) {
            return (
              <div style={{ overflowX: 'auto', margin: '20px 0' }}>
                <table style={{ 
                  width: '100%', 
                  borderCollapse: 'collapse', 
                  background: 'rgba(0,0,0,0.02)',
                  borderRadius: '12px',
                  border: '1px solid var(--border-glass)'
                }}>
                  {children}
                </table>
              </div>
            );
          },
          th({ children }) {
            return (
              <th style={{ 
                borderBottom: '2px solid var(--border-glass)', 
                padding: '12px', 
                textAlign: 'left',
                color: 'var(--accent)',
                fontWeight: 700
              }}>
                {children}
              </th>
            );
          },
          td({ children }) {
            return (
              <td style={{ 
                borderBottom: '1px solid var(--border-glass)', 
                padding: '12px'
              }}>
                {children}
              </td>
            );
          },
          blockquote({ children }) {
            return (
              <blockquote style={{ 
                borderLeft: '4px solid var(--accent)', 
                margin: '12px 0', 
                padding: '8px 16px',
                background: 'rgba(124, 77, 255, 0.05)',
                fontStyle: 'italic',
                borderRadius: '0 8px 8px 0'
              }}>
                {children}
              </blockquote>
            );
          },
          p({ children }) {
            // Avoid nesting block elements in <p> to prevent hydration errors
            return <div style={{ marginBottom: '8px' }}>{children}</div>;
          },
          a({ node, href, children, ...props }: any) {
            if (href && href.startsWith('chunk:')) {
              const chunkId = href.substring(6);
              return (
                <span 
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setActiveChunkId(chunkId);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(37, 99, 235, 0.1)',
                    border: '1px solid rgba(37, 99, 235, 0.25)',
                    color: '#2563eb',
                    padding: '1px 5px',
                    borderRadius: '9999px',
                    fontSize: '10px',
                    fontWeight: 700,
                    margin: '0 2px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    verticalAlign: 'super',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = 'rgba(37, 99, 235, 0.2)';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = 'rgba(37, 99, 235, 0.1)';
                  }}
                >
                  {children}
                </span>
              );
            }
            return <a href={href} {...props}>{children}</a>;
          }
        }}
      >
        {processedContent}
      </ReactMarkdown>

      {/* Citations Modal Overlay */}
      {activeChunkId && (
        <div 
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }} 
          onClick={() => setActiveChunkId(null)}
        >
          <div 
            style={{
              background: '#ffffff',
              padding: 20,
              borderRadius: 12,
              maxWidth: 500,
              width: '90%',
              maxHeight: '75vh',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              color: '#1f2937',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
            }} 
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(0,0,0,0.06)', paddingBottom: 8 }}>
              <h4 style={{ fontWeight: 600, fontSize: 13, color: '#2563eb', margin: 0 }}>
                Nguồn tài liệu: {chunkDocName || 'Đang tải...'} {chunkPageNum ? `(Trang ${chunkPageNum})` : ''}
              </h4>
              <button 
                onClick={() => setActiveChunkId(null)} 
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#4b5563', padding: 4 }}
              >
                ✕
              </button>
            </div>
            <div style={{ flex: 1, overflow: 'auto', fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', color: '#374151', paddingRight: 4 }}>
              {isChunkLoading ? 'Đang tải nội dung nguồn...' : chunkContent || 'Không tìm thấy nội dung.'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
