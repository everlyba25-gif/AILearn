'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Book, Spine, Page, PageStatus, Block, BlockStatus } from '@/types/book.types';
import { ArrowLeft, BookOpen, Loader2, MessageSquare, Send, CheckCircle } from 'lucide-react';
import BlockRenderer from './BlockRenderer';
import MarkdownRenderer from '@/components/chat/MarkdownRenderer';

interface BookReaderProps {
  bookId: string;
  onBack: () => void;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

export default function BookReader({ bookId, onBack }: BookReaderProps) {
  const [book, setBook] = useState<Book | null>(null);
  const [spine, setSpine] = useState<Spine | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<Page | null>(null);

  // Compile state
  const [isCompilingPage, setIsCompilingPage] = useState(false);
  const [loading, setLoading] = useState(true);

  // Chat states (per page history)
  const [chatHistories, setChatHistories] = useState<Record<string, ChatMessage[]>>({});
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadBookDetails();
  }, [bookId]);

  useEffect(() => {
    if (activePageId) {
      loadPageDetails(activePageId);
    }
  }, [activePageId]);

  const loadBookDetails = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/books/${bookId}`);
      if (res.ok) {
        const data = await res.json();
        setBook(data.book);
        setSpine(data.spine);
        setPages(data.pages || []);
        if (data.pages?.length > 0) {
          setActivePageId(data.pages[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load book:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadPageDetails = async (pageId: string) => {
    try {
      const res = await fetch(`/api/books/${bookId}/pages/${pageId}`);
      if (res.ok) {
        const data = await res.json();
        setActivePage(data.page);
      }
    } catch (err) {
      console.error('Failed to load page:', err);
    }
  };

  const handleCompilePage = async () => {
    if (!activePageId || isCompilingPage) return;
    setIsCompilingPage(true);
    try {
      const res = await fetch(`/api/books/${bookId}/pages/${activePageId}/compile`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setActivePage(data.page);
        setPages((prev) => prev.map((p) => (p.id === activePageId ? data.page : p)));
      }
    } catch (err) {
      console.error('Failed to compile page:', err);
    } finally {
      setIsCompilingPage(false);
    }
  };

  // Build page context for RAG Chat limit
  const getPageContext = () => {
    if (!activePage) return '';
    const titleContext = `Trang sách: ${activePage.title}`;
    const objectivesContext = `Mục tiêu học tập: ${activePage.learning_objectives?.join(', ')}`;
    const blocksContent = activePage.blocks
      ?.filter((b) => b.type === 'text' || b.type === 'callout')
      .map((b) => b.payload?.content || '')
      .join('\n\n');
    return [titleContext, objectivesContext, blocksContent].join('\n\n');
  };

  const handleSendChat = async () => {
    const text = input.trim();
    if (!text || chatLoading || !activePageId) return;

    const userMsg: ChatMessage = { id: Date.now(), role: 'user', content: text };
    const currentHistory = chatHistories[activePageId] || [];
    const updated = [...currentHistory, userMsg];

    setChatHistories((prev) => ({ ...prev, [activePageId]: updated }));
    setInput('');
    setChatLoading(true);

    const pageContext = getPageContext();
    const payloadMessages = updated.map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: payloadMessages,
          mode: 'chat',
          soulId: 'deepthink',
          cardContext: pageContext, // reuse cardContext param to enforce page-specific prompt constraints
        }),
      });

      if (!res.ok) throw new Error('Chat failed');

      const reader = res.body?.getReader();
      const decoder = new TextDecoder('utf-8');
      if (!reader) return;

      let buffer = '';
      let streamedResponse = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const cleaned = line.trim();
          if (!cleaned) continue;
          if (cleaned.startsWith('data: ')) {
            const dataStr = cleaned.slice(6);
            try {
              const parsed = JSON.parse(dataStr);
              if (parsed.token) {
                streamedResponse += parsed.token;
                // remove reasoning tags if any
                const cleanContent = streamedResponse.replace(/<think>[\s\S]*?(<\/think>|$)/, '').trim();
                setChatHistories((prev) => {
                  const history = prev[activePageId] || [];
                  const last = history[history.length - 1];
                  if (last && last.role === 'assistant') {
                    return {
                      ...prev,
                      [activePageId]: [...history.slice(0, -1), { ...last, content: cleanContent }],
                    };
                  }
                  return {
                    ...prev,
                    [activePageId]: [...history, { id: Date.now(), role: 'assistant', content: cleanContent }],
                  };
                });
              }
            } catch (e) {
              // ignore partial json
            }
          }
        }
      }
    } catch (err) {
      console.error('Chat error:', err);
      setChatHistories((prev) => {
        const history = prev[activePageId] || [];
        return {
          ...prev,
          [activePageId]: [...history, { id: Date.now(), role: 'assistant', content: 'Lỗi kết nối AI.' }],
        };
      });
    } finally {
      setChatLoading(false);
      setTimeout(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      }, 50);
    }
  };

  const activeHistory = activePageId ? chatHistories[activePageId] || [] : [];

  if (loading) {
    return (
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', height: '300px' }}>
        <Loader2 className="spin" size={32} style={{ animation: 'spin 1s linear infinite', color: 'var(--accent)' }} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, height: 'calc(100vh - 120px)', minHeight: 0 }}>
      {/* Book header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '16px', borderBottom: '1px solid var(--border-glass)', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button onClick={onBack} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
            <ArrowLeft size={20} />
          </button>
          <div>
            <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>{book?.title}</h2>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: 0 }}>{book?.description}</p>
          </div>
        </div>
      </div>

      {/* Reader Layout */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, marginTop: '16px' }}>
        {/* Sidebar Left: Pages List */}
        <div style={{ width: '220px', borderRight: '1px solid var(--border-glass)', paddingRight: '16px', display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', flexShrink: 0 }}>
          <h3 style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 8px' }}>Mục lục</h3>
          {pages.map((p, idx) => {
            const isActive = p.id === activePageId;
            return (
              <button
                key={p.id}
                onClick={() => setActivePageId(p.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: isActive ? 'rgba(124, 77, 255, 0.08)' : 'none',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 12px',
                  color: isActive ? 'var(--accent)' : 'var(--text-main)',
                  fontSize: '13px',
                  fontWeight: isActive ? 700 : 500,
                  textAlign: 'left',
                  cursor: 'pointer',
                  width: '100%',
                }}
              >
                <BookOpen size={14} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {idx + 1}. {p.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Center Panel: Content blocks */}
        <div style={{ flex: 1, padding: '0 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {activePage ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--border-glass)', paddingBottom: '12px' }}>
                <div>
                  <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>{activePage.title}</h1>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                    {activePage.learning_objectives?.map((obj, i) => (
                      <span key={i} style={{ fontSize: '11px', color: 'var(--text-dim)', background: 'rgba(0,0,0,0.03)', padding: '2px 8px', borderRadius: '999px' }}>
                        ✓ {obj}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  {activePage.status === PageStatus.READY ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#16a34a', background: 'rgba(34,197,94,0.1)', padding: '2px 8px', borderRadius: '999px', fontWeight: 600 }}>
                      <CheckCircle size={12} />
                      Đã biên soạn
                    </span>
                  ) : null}
                </div>
              </div>

              {activePage.status === PageStatus.PENDING || activePage.status === PageStatus.PLANNING ? (
                <div style={{ padding: '40px', textAlign: 'center', border: '1px dashed var(--border-glass)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                  <p style={{ fontSize: '14px', color: 'var(--text-dim)', margin: 0 }}>Trang sách này chưa được sinh nội dung chi tiết.</p>
                  <button
                    onClick={handleCompilePage}
                    disabled={isCompilingPage}
                    style={{
                      background: 'var(--accent)',
                      color: 'white',
                      border: 'none',
                      borderRadius: 'var(--radius-md)',
                      padding: '10px 16px',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: isCompilingPage ? 'default' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    {isCompilingPage ? (
                      <Loader2 className="spin" size={14} style={{ animation: 'spin 1s linear infinite' }} />
                    ) : null}
                    <span>Bắt đầu Biên soạn Trang</span>
                  </button>
                </div>
              ) : activePage.status === PageStatus.GENERATING ? (
                <div style={{ padding: '60px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', color: 'var(--text-dim)', fontSize: '14px' }}>
                  <Loader2 className="spin" size={24} style={{ animation: 'spin 1s linear infinite', color: 'var(--accent)' }} />
                  <span>AI đang biên soạn nội dung chi tiết cho trang sách này...</span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', paddingBottom: '32px' }}>
                  {activePage.blocks?.map((block) => (
                    <BlockRenderer key={block.id} block={block} />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Loader2 className="spin" size={24} style={{ animation: 'spin 1s linear infinite' }} />
            </div>
          )}
        </div>

        {/* Sidebar Right: Page Chat */}
        <div style={{ width: '280px', borderLeft: '1px solid var(--border-glass)', paddingLeft: '16px', display: 'flex', flexDirection: 'column', height: '100%', flexShrink: 0 }}>
          <h3 style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <MessageSquare size={14} />
            <span>Hỏi gia sư trang này</span>
          </h3>

          <div
            ref={scrollRef}
            style={{
              flex: 1,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              paddingRight: '4px',
              paddingBottom: '10px',
            }}
          >
            {activeHistory.length === 0 && (
              <p style={{ fontSize: '13px', color: 'var(--text-dim)', fontStyle: 'italic', margin: 0 }}>
                Hỏi đáp về nội dung trang này — AI chỉ giải đáp dựa trên phạm vi bài đọc hiện tại.
              </p>
            )}
            {activeHistory.map((m) => (
              <div
                key={m.id}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '90%',
                  padding: '8px 12px',
                  borderRadius: m.role === 'user' ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
                  background: m.role === 'user' ? 'var(--accent)' : 'rgba(0,0,0,0.04)',
                  color: m.role === 'user' ? 'white' : 'var(--text-main)',
                  fontSize: '13px',
                  lineHeight: 1.5,
                }}
              >
                {m.role === 'user' ? <span>{m.content}</span> : <MarkdownRenderer content={m.content} />}
              </div>
            ))}

            {chatLoading && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-dim)', fontSize: '12px' }}>
                <Loader2 className="spin" size={12} style={{ animation: 'spin 1s linear infinite' }} />
                <span>Đang suy nghĩ...</span>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-glass)', flexShrink: 0 }}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSendChat();
                }
              }}
              placeholder="Hỏi về trang này..."
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-glass)',
                background: 'var(--bg-glass)',
                color: 'var(--text-main)',
                fontSize: '13px',
                outline: 'none',
              }}
            />
            <button
              onClick={handleSendChat}
              disabled={chatLoading || !input.trim() || !activePage || activePage.status !== PageStatus.READY}
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                background: 'var(--accent)',
                border: 'none',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: chatLoading || !input.trim() ? 'default' : 'pointer',
                opacity: chatLoading || !input.trim() || !activePage || activePage.status !== PageStatus.READY ? 0.5 : 1,
              }}
            >
              <Send size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
