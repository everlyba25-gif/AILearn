'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Send, Loader2 } from 'lucide-react';
import BlockRenderer from '@/components/living-book/BlockRenderer';
import MermaidRenderer from '@/components/chat/MermaidRenderer';
import type { Book, CoverageResult } from '@/services/living-book/book.models';
import { conceptGraphToMermaid } from '@/services/living-book/spine.synthesizer';
import SpineEditor from '@/components/book/SpineEditor';
import BookHealthBanner from '@/components/book/BookHealthBanner';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

export default function BookReader() {
  const params = useParams();
  const router = useRouter();
  const bookId = String(params.id);

  const [book, setBook] = useState<Book | null>(null);
  const [activeChapter, setActiveChapter] = useState(0);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [coverage, setCoverage] = useState<CoverageResult[]>([]);

  // Per-page chat state (context-limited to the active page).
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    const res = await fetch(`/api/living-book/${bookId}`);
    if (res.ok) {
      const data = await res.json();
      setBook(data.book);
      const firstChapter = data.book.spine.chapters[0];
      if (firstChapter) setActivePageId(firstChapter.page_ids[0] ?? null);
    }
    const covRes = await fetch(`/api/living-book/${bookId}/coverage`);
    if (covRes.ok) {
      const covData = await covRes.json();
      setCoverage(covData.coverage ?? []);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  const startCompile = async () => {
    setCompiling(true);
    try {
      await fetch(`/api/living-book/${bookId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priorityPage: activePageId ?? undefined }),
      });
      // Poll until the active page is ready.
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 500));
        const res = await fetch(`/api/living-book/${bookId}`);
        if (res.ok) {
          const data = await res.json();
          setBook(data.book);
          const page = data.book.pages.find((p: any) => p.id === activePageId);
          if (page && page.status === 'ready') break;
        }
      }
    } finally {
      setCompiling(false);
    }
  };

  const handleConfirmSpine = async (updatedSpine: any) => {
    setCompiling(true);
    try {
      const saveRes = await fetch(`/api/living-book/${bookId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spine: updatedSpine }),
      });
      if (!saveRes.ok) throw new Error('Failed to update spine');
      const savedData = await saveRes.json();
      setBook(savedData.book);

      // Start compilation queue
      await fetch(`/api/living-book/${bookId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priorityPage: activePageId ?? undefined }),
      });

      // Poll until the active page is ready.
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 500));
        const res = await fetch(`/api/living-book/${bookId}`);
        if (res.ok) {
          const data = await res.json();
          setBook(data.book);
          const page = data.book.pages.find((p: any) => p.id === activePageId);
          if (page && page.status === 'ready') break;
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCompiling(false);
    }
  };

  const handleNodeClick = (nodeId: string) => {
    if (!book) return;
    const cleanId = nodeId.toLowerCase().trim();
    const matchedChIndex = book.spine.chapters.findIndex(
      (c) => c.id.toLowerCase().includes(cleanId) || c.title.toLowerCase().includes(cleanId)
    );
    if (matchedChIndex !== -1) {
      setActiveChapter(matchedChIndex);
      const ch = book.spine.chapters[matchedChIndex];
      if (ch.page_ids.length > 0) {
        setActivePageId(ch.page_ids[0]);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Reset chat when switching pages (context is per-page only).
  useEffect(() => {
    setMessages([]);
    setInput('');
  }, [activePageId]);

  const activePage = book?.pages.find((p) => p.id === activePageId) ?? null;

  const sendChat = async () => {
    const content = input.trim();
    if (!content || chatLoading || !activePage) return;
    const userMsg: ChatMessage = { id: Date.now(), role: 'user', content };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updated.map((m) => ({ role: m.role, content: m.content })),
          mode: 'chat',
          soulId: 'socratic',
          // Context-limited: ONLY this page's content (never the whole book).
          cardContext: `[NGỮ CẢNH TRANG ${activePage.title}]\n${activePage.blocks
            .map((b) => (b.payload as any)?.markdown ?? b.params?.markdown ?? '')
            .filter(Boolean)
            .join('\n\n')}`,
        }),
      });
      if (!res.ok) throw new Error('Stream failed');
      const reader = res.body?.getReader();
      const decoder = new TextDecoder('utf-8');
      if (!reader) return;
      let buffer = '';
      let streamed = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const cleaned = line.trim();
          if (!cleaned.startsWith('data: ')) continue;
          try {
            const parsed = JSON.parse(cleaned.slice(6));
            if (parsed.token) {
              streamed += parsed.token;
              const clean = streamed.replace(/<think>[\s\S]*?(<\/think>|$)/, '').trim();
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last && last.role === 'assistant') {
                  return [...prev.slice(0, -1), { ...last, content: clean }];
                }
                return [...prev, { id: Date.now(), role: 'assistant', content: clean }];
              });
            }
          } catch {
            /* ignore partial json */
          }
        }
      }
    } catch {
      setMessages((prev) => [...prev, { id: Date.now(), role: 'assistant', content: 'Lỗi kết nối AI.' }]);
    } finally {
      setChatLoading(false);
      setTimeout(() => scrollRef.current?.scrollTo({ top: 1e9, behavior: 'smooth' }), 50);
    }
  };

  if (!book) {
    return <div style={{ padding: '24px', color: 'var(--text-dim)' }}>Đang tải sách…</div>;
  }

  const conceptMermaid = conceptGraphToMermaid(book.spine.concept_graph);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr 320px', gap: '0', height: '100vh' }}>
      {/* Sidebar: chapters + pages */}
      <aside style={{ borderRight: '1px solid var(--border-glass)', padding: '16px', overflowY: 'auto' }}>
        <Link href="/living-book" style={{ fontSize: '13px', color: 'var(--accent)', textDecoration: 'none' }}>← Thư viện</Link>
        <h2 style={{ fontSize: '16px', margin: '12px 0' }}>{book.title}</h2>
        {book.spine.chapters.map((ch, ci) => (
          <div key={ch.id} style={{ marginBottom: '12px' }}>
            <div
              onClick={() => setActiveChapter(ci)}
              style={{ fontSize: '13px', fontWeight: 600, cursor: 'pointer', color: activeChapter === ci ? 'var(--accent)' : 'var(--text-main)' }}
            >
              {ci + 1}. {ch.title}
            </div>
            {ch.page_ids.map((pid) => (
              <div
                key={pid}
                onClick={() => setActivePageId(pid)}
                style={{
                  fontSize: '12px',
                  paddingLeft: '12px',
                  cursor: 'pointer',
                  color: activePageId === pid ? 'var(--accent)' : 'var(--text-dim)',
                }}
              >
                • Trang {pid}
              </div>
            ))}
          </div>
        ))}
      </aside>

      {/* Main: page content */}
      <main style={{ padding: '24px', overflowY: 'auto' }}>
        <BookHealthBanner coverage={coverage} />
        {book.status === 'spine_ready' ? (
          <SpineEditor spine={book.spine} onConfirm={handleConfirmSpine} loading={compiling} />
        ) : !activePage ? (
          <div style={{ textAlign: 'center', padding: '60px 20px' }}>
            <p style={{ color: 'var(--text-dim)', marginBottom: '16px' }}>
              Trang này chưa được biên soạn.
            </p>
            <button
              onClick={startCompile}
              disabled={compiling}
              style={{ padding: '12px 20px', borderRadius: '12px', background: 'var(--accent)', border: 'none', color: 'white', fontWeight: 600 }}
            >
              {compiling ? 'Đang biên soạn…' : 'Biên soạn trang'}
            </button>
          </div>
        ) : (
          <>
            {activePage.blocks.map((b) => (
              <BlockRenderer key={b.id} block={b} />
            ))}
            {book.spine.chapters[activeChapter]?.page_ids.length === 0 && (
              <p style={{ color: 'var(--text-dim)' }}>Chương này chưa có trang.</p>
            )}
          </>
        )}

        {book.spine.concept_graph.nodes.length > 0 && (
          <div style={{ marginTop: '32px' }}>
            <h3 style={{ fontSize: '16px', marginBottom: '8px' }}>Đồ thị khái niệm</h3>
            <MermaidRenderer chart={conceptMermaid} onNodeClick={handleNodeClick} />
          </div>
        )}
      </main>

      {/* Per-page chat */}
      <aside style={{ borderLeft: '1px solid var(--border-glass)', padding: '16px', display: 'flex', flexDirection: 'column' }}>
        <h3 style={{ fontSize: '14px', marginBottom: '8px' }}>
          💬 Chat trang{activePage ? `: ${activePage.title}` : ''}
        </h3>
        <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {messages.length === 0 && (
            <p style={{ fontSize: '12px', color: 'var(--text-dim)', fontStyle: 'italic' }}>
              Hỏi về nội dung trang này — AI chỉ trả lời dựa trên trang này.
            </p>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                padding: '8px 12px',
                borderRadius: m.role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                background: m.role === 'user' ? 'var(--accent)' : 'var(--bg-glass)',
                color: m.role === 'user' ? 'white' : 'var(--text-main)',
                fontSize: '13px',
              }}
            >
              {m.content}
            </div>
          ))}
          {chatLoading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-dim)', fontSize: '12px' }}>
              <Loader2 size={12} className="spin" style={{ animation: 'spin 1s linear infinite' }} /> Đang suy nghĩ…
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendChat()}
            placeholder="Hỏi về trang này…"
            disabled={!activePage}
            style={{ flex: 1, padding: '10px', borderRadius: '10px', border: '1px solid var(--border-glass)', background: 'var(--bg-glass)', color: 'var(--text-main)', fontSize: '13px' }}
          />
          <button
            onClick={sendChat}
            disabled={chatLoading || !input.trim() || !activePage}
            style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'var(--accent)', border: 'none', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: chatLoading || !input.trim() ? 0.5 : 1 }}
          >
            <Send size={15} />
          </button>
        </div>
      </aside>
    </div>
  );
}
