'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, User, Bell, Search, Settings, GraduationCap, Plus, FileText, ArrowLeft, ChevronDown, ChevronUp, Check, Copy, RefreshCw, Trash2, Shield, Cloud, Download, CheckCircle2, AlertTriangle, Menu } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import ModeSelector from '@/components/chat/ModeSelector';
import ChatInput from '@/components/chat/ChatInput';
import MarkdownRenderer from '@/components/chat/MarkdownRenderer';
import WebSearchSources, { WebSearchState } from '@/components/chat/WebSearchSources';
import MathAnimator from '@/components/workspace/MathAnimator';
import DocumentHub from '@/components/documents/DocumentHub';
import GuidedWorkspace from '@/components/guided/GuidedWorkspace';
import SoulEditorModal from '@/components/workspace/SoulEditorModal';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  source?: string;
}

interface ChatSession {
  id: number;
  title: string;
  mode: string;
  project_id: number | null;
  document_id: number | null;
}

interface SoulSummary {
  id: string;
  name: string;
  avatar?: string;
  description?: string;
}

export default function WebPage() {
  const [mode, setMode] = useState('chat');
  const [souls, setSouls] = useState<SoulSummary[]>([]);
  const [currentSoulId, setCurrentSoulId] = useState<string | null>(null);

  // Database session states
  const [currentSessionId, setCurrentSessionId] = useState<number | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);

  // Streaming and abort states
  const [isLoading, setIsLoading] = useState(false);
  const [thinkingText, setThinkingText] = useState('');
  const [assistantText, setAssistantText] = useState('');
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  
  // Local AI states
  const [isPrivate, setIsPrivate] = useState(false);
  
  // UI states
  const [showDocumentHub, setShowDocumentHub] = useState(false);
  const [showGuided, setShowGuided] = useState(false);
  const [showSoulEditor, setShowSoulEditor] = useState(false);
  const [editingSoulId, setEditingSoulId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [isThinkingExpanded, setIsThinkingExpanded] = useState<Record<number, boolean>>({});
  const [isStreamingThinkingExpanded, setIsStreamingThinkingExpanded] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Web search state (drives the Sources panel above the assistant bubble)
  const [webSearchState, setWebSearchState] = useState<WebSearchState | null>(null);
  const pendingWebSearchRef = useRef<{ query: string } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadSouls = async () => {
    try {
      const res = await fetch('/api/souls');
      if (res.ok) {
        const data = (await res.json()) as SoulSummary[];
        setSouls(data);
        if (!currentSoulId && data.length > 0) setCurrentSoulId(data[0].id);
      }
    } catch (err) {
      console.error('Failed to load souls:', err);
    }
  };

  useEffect(() => {
    loadSouls();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const currentSoul: SoulSummary | undefined =
    souls.find((s) => s.id === currentSoulId) ?? souls[0];

  const getDefaultGreeting = (targetMode: string): Message[] => {
    switch(targetMode) {
      case 'solve': 
        return [{ id: 1, role: 'assistant', content: 'Hãy nhập đề bài toán/lý hoặc chọn tài liệu tham khảo, tôi sẽ giải chi tiết giúp bạn.' }];
      case 'quiz': 
        return [{ id: 1, role: 'assistant', content: 'Bạn muốn làm trắc nghiệm kiểm tra kiến thức về chủ đề gì?' }];
      case 'research': 
        return [{ id: 1, role: 'assistant', content: 'Nhập chủ đề bạn muốn phân tích sâu hoặc lập báo cáo nghiên cứu.' }];
      case 'animator': 
        return [{ id: 1, role: 'assistant', content: 'Tôi sẽ giúp bạn vẽ đồ thị và minh họa các chuyển động. Nhập công thức hoặc hàm số để vẽ.' }];
      default: 
        return [{ id: 1, role: 'assistant', content: 'Chào mừng bạn đến với AILearn! 👋 Tôi là Gia sư AI cá nhân của bạn. Hôm nay chúng ta sẽ ôn luyện kiến thức gì nào?' }];
    }
  };

  // Fetch list of sessions when mode changes
  const fetchSessions = async (targetMode: string) => {
    try {
      const res = await fetch(`/api/sessions?mode=${targetMode}`);
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
      }
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
    }
  };

  useEffect(() => {
    fetchSessions(mode);
    handleNewSession();
  }, [mode]);

  const handleNewSession = () => {
    setCurrentSessionId(null);
    setMessages(getDefaultGreeting(mode));
  };

  const handleLoadSession = async (sessionId: number) => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/messages`);
      if (res.ok) {
        const data = await res.json();
        if (data.length === 0) {
          setMessages(getDefaultGreeting(mode));
        } else {
          setMessages(data);
        }
        setCurrentSessionId(sessionId);
        setShowHistory(false);
      }
    } catch (err) {
      console.error('Failed to load session:', err);
    }
  };

  const handleDeleteSession = async (sessionId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, { method: 'DELETE' });
      if (res.ok) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        if (currentSessionId === sessionId) {
          handleNewSession();
        }
      }
    } catch (err) {
      console.error('Failed to delete session:', err);
    }
  };

  const handleStop = async () => {
    if (abortController) {
      abortController.abort();
      setIsLoading(false);
      setAbortController(null);

      // Trigger Answer-Now fast-path synthesis if there is a partial response
      if (assistantText.trim()) {
        const originalMessage = messages[messages.length - 1]?.content || '';
        setIsLoading(true);
        try {
          const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messages: messages,
              mode: 'chat',
              soulId: currentSoul?.id ?? '',
              sessionId: currentSessionId,
              cardContext: `[KẾT QUẢ TRUNG GIAN DO NGƯỜI DÙNG CẮT NGANG]\nYêu cầu gốc: ${originalMessage}\nKết quả một phần đã sinh ra: ${assistantText}\n\nHãy tổng hợp nhanh câu trả lời tốt nhất dựa trên phần kết quả này.`
            })
          });
          if (res.ok) {
            const reader = res.body?.getReader();
            const decoder = new TextDecoder('utf-8');
            if (!reader) return;
            setAssistantText(''); // clear to stream the fast-path answer
            let buffer = '';
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';
              for (const line of lines) {
                const cleaned = line.trim();
                if (cleaned.startsWith('data: ')) {
                  try {
                    const parsed = JSON.parse(cleaned.slice(6));
                    if (parsed.token) {
                      setAssistantText(prev => prev + parsed.token);
                    }
                  } catch (e) {}
                }
              }
            }
          }
        } catch (err) {
          console.error('Answer-Now synthesis failed:', err);
        } finally {
          setIsLoading(false);
        }
      }
    }
  };

  const handleSend = async (content: string, projectId: number | null = null, documentId: number | null = null, topicId: number | null = null) => {
    let activeSessionId = currentSessionId;

    if (!activeSessionId) {
      try {
        const title = content.substring(0, 30) || 'Cuộc thảo luận';
        const res = await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            mode,
            projectId,
            documentId
          })
        });
        if (res.ok) {
          const sessData = await res.json();
          activeSessionId = sessData.id;
          setCurrentSessionId(activeSessionId);
          fetchSessions(mode);
        }
      } catch (err) {
        console.error('Failed to create session:', err);
      }
    }

    const userMsgId = Date.now();
    const newUserMsg: Message = { id: userMsgId, role: 'user', content };
    const updatedMessages = [...messages, newUserMsg];
    setMessages(updatedMessages);

    setIsLoading(true);
    setThinkingText('');
    setAssistantText('');
    setIsStreamingThinkingExpanded(true);

    let elapsedInterval: any;
    const startTime = Date.now();
    setElapsedSeconds(0);
    elapsedInterval = setInterval(() => {
      setElapsedSeconds(Math.round((Date.now() - startTime) / 1000));
    }, 500);

    const controller = new AbortController();
    setAbortController(controller);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages,
          mode,
          soulId: currentSoul?.id ?? '',
          projectId,
          documentId,
          topicId,
          sessionId: activeSessionId
        }),
        signal: controller.signal
      });

      if (!res.ok) throw new Error('Stream failed');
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

                // Detect a web_search intent block emitted by the LLM.
                handleWebSearchIntent(streamedResponse);

                let thinking = '';
                let cleanContent = stripWebSearchBlock(streamedResponse);
                const thinkMatch = streamedResponse.match(/<think>([\s\S]*?)(<\/think>|$)/);
                if (thinkMatch) {
                  thinking = thinkMatch[1];
                  cleanContent = stripWebSearchBlock(streamedResponse).replace(/<think>[\s\S]*?(<\/think>|$)/, '').trim();
                }
                setThinkingText(thinking);
                setAssistantText(cleanContent);
              }
            } catch (e) {
              // ignore partial json parse errors
            }
          }
        }
      }

      // If the LLM requested a web search, perform it and run a follow-up pass.
      const pending = pendingWebSearchRef.current;
      if (pending) {
        pendingWebSearchRef.current = null;
        await runWebSearchFollowUp(
          pending.query,
          updatedMessages,
          controller.signal,
          { projectId, documentId, topicId, activeSessionId, soulId: currentSoul?.id ?? '' }
        );
      } else if (activeSessionId) {
        await handleLoadSession(activeSessionId);
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('Aborted stream');
        if (activeSessionId) {
          await handleLoadSession(activeSessionId);
        }
      } else {
        console.error('Chat error:', err);
        const errorMsg: Message = { id: Date.now() + 1, role: 'assistant', content: 'Lỗi kết nối AI.' };
        setMessages(prev => [...prev, errorMsg]);
      }
    } finally {
      if (elapsedInterval) clearInterval(elapsedInterval);
      setIsLoading(false);
      setAbortController(null);
    }
  };

  const handleCopy = (id: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // ─── Web search helpers ──────────────────────────────────────────────────────

  const WEB_SEARCH_RE = /```web_search\s*(\{[\s\S]*?\})\s*```/;

  const stripWebSearchBlock = (text: string): string => text.replace(WEB_SEARCH_RE, '').trim();

  /**
   * Detect a web_search intent block in the streamed response and remember the
   * query so we can run the search once the stream finishes. Only the first
   * block is honored per turn.
   */
  const handleWebSearchIntent = (text: string) => {
    if (pendingWebSearchRef.current) return;
    const match = text.match(WEB_SEARCH_RE);
    if (!match) return;
    try {
      const data = JSON.parse(match[1]);
      const query = (data.query || '').toString().trim();
      if (query) {
        pendingWebSearchRef.current = { query };
        setWebSearchState({ query, status: 'loading', results: [] });
      }
    } catch {
      /* ignore malformed block */
    }
  };

  /**
   * Perform the web search via /api/web-search, then stream a follow-up chat
   * pass with the retrieved web context inlined (so the LLM can answer with
   * citations). Updates the same assistant bubble.
   */
  const runWebSearchFollowUp = async (
    query: string,
    baseMessages: Message[],
    signal?: AbortSignal,
    ctx?: { projectId?: number | null; documentId?: number | null; topicId?: number | null; activeSessionId?: number | null; soulId?: string | null }
  ) => {
    let searchResults: WebSearchState['results'] = [];
    let webContext = '';

    try {
      const res = await fetch('/api/web-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          platform: Capacitor.isNativePlatform() ? 'mobile' : 'web',
        }),
        signal,
      });
      if (res.ok) {
        const data = await res.json();
        searchResults = (data.results || []).map((r: any) => ({
          title: r.title || r.url,
          url: r.url,
          snippet: r.snippet,
        }));
        const contents = (data.contents || []).filter((c: any) => c.content);
        webContext = contents
          .map((c: any) => `### Nguồn: ${c.title || c.url}\n${c.url}\n\n${c.content}`)
          .join('\n\n---\n\n');
      }
    } catch (err) {
      console.error('[web-search] follow-up search failed:', err);
    }

    setWebSearchState(
      searchResults.length > 0
        ? { query, status: 'done', results: searchResults, contentsCount: webContext ? 1 : 0 }
        : { query, status: 'done', results: [] }
    );

    const followUpMessages = [
      ...baseMessages,
      { role: 'user', content: `[KẾT QUẢ WEB TRẢ VỀ TỪ TRUY VẤN: "${query}"]\n${webContext}\n\nHãy trả lời câu hỏi của người dùng dựa trên kết quả web trên, kèm theo trích dẫn nguồn dạng [tiêu đề](url). Nếu không có thông tin phù hợp, hãy nói rõ.` } as any,
    ];

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: followUpMessages,
          mode,
          soulId: ctx?.soulId ?? currentSoul?.id ?? '',
          projectId: ctx?.projectId ?? null,
          documentId: ctx?.documentId ?? null,
          topicId: ctx?.topicId ?? null,
          sessionId: ctx?.activeSessionId ?? null,
        }),
        signal,
      });

      if (!res.ok) throw new Error('Follow-up stream failed');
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
          if (!cleaned || !cleaned.startsWith('data: ')) continue;
          try {
            const parsed = JSON.parse(cleaned.slice(6));
            if (parsed.token) {
              streamed += parsed.token;
              const clean = streamed.replace(/<think>[\s\S]*?(<\/think>|$)/, '').trim();
              setAssistantText(clean);
            }
          } catch {
            /* ignore */
          }
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('[web-search] follow-up chat failed:', err);
      }
    } finally {
      if (ctx?.activeSessionId) {
        await handleLoadSession(ctx.activeSessionId);
      }
    }
  };

  const handleDeletePair = async (userMsgId: number, assistantMsgId: number) => {
    if (!currentSessionId) {
      setMessages(prev => prev.filter(m => m.id !== userMsgId && m.id !== assistantMsgId));
      return;
    }

    try {
      const res = await fetch(
        `/api/sessions/${currentSessionId}/messages?userMessageId=${userMsgId}&assistantMessageId=${assistantMsgId}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setMessages(prev => prev.filter(m => m.id !== userMsgId && m.id !== assistantMsgId));
      }
    } catch (err) {
      console.error('Failed to delete message pair:', err);
    }
  };

  const handleRetry = async (userMsgId: number, assistantMsgId: number, promptContent: string) => {
    await handleDeletePair(userMsgId, assistantMsgId);
    handleSend(promptContent, null, null);
  };

  const scrollToBottom = () => {
    if (scrollAreaRef.current) {
      const { scrollHeight, clientHeight } = scrollAreaRef.current;
      scrollAreaRef.current.scrollTo({
        top: scrollHeight - clientHeight,
        behavior: 'smooth'
      });
    }
  };

  useEffect(() => {
    const timer = setTimeout(scrollToBottom, 100);
    return () => clearTimeout(timer);
  }, [messages, isLoading, mode]);

  if (!mounted) return null;

  return (
    <>
      {showDocumentHub ? (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', width: '100%', overflow: 'hidden' }}>
          <header style={{
            padding: '20px 32px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid var(--border-glass)',
            flexShrink: 0
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
              <button
                onClick={() => setShowDocumentHub(false)}
                style={{
                  background: 'none', border: 'none',
                  color: 'var(--text-dim)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center',
                  fontSize: '14px', padding: 0
                }}
              >
                <ArrowLeft size={16} style={{ marginRight: '8px' }} /> Quay lại
              </button>
              <h1 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>Tài liệu học tập</h1>
            </div>
          </header>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <DocumentHub />
          </div>
        </div>
      ) : (
        <div className="web-layout">
          {/* 1. Left Navigation Sidebar */}
          <aside className="web-sidebar">
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '32px' }}>
              <div style={{ 
                width: '40px', height: '40px', borderRadius: '12px', 
                background: 'linear-gradient(135deg, var(--accent), var(--secondary))',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px'
              }}>
                🎓
              </div>
              <div>
                <h2 style={{ fontSize: '16px', fontWeight: 800 }}>AILearn Web</h2>
                <p style={{ fontSize: '10px', color: 'var(--text-dim)' }}>Học tập tương tác</p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '28px', flex: 1 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <h3 style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', letterSpacing: '1px', textTransform: 'uppercase', margin: 0 }}>Gia sư</h3>
                  <button
                    onClick={() => { setEditingSoulId(null); setShowSoulEditor(true); }}
                    title="Tạo gia sư mới"
                    style={{
                      background: 'rgba(124,77,255,0.15)', border: '1px solid rgba(124,77,255,0.3)',
                      color: '#a78bfa', cursor: 'pointer',
                      fontSize: '14px', lineHeight: 1, padding: '3px 8px',
                      borderRadius: '8px', fontWeight: 700,
                    }}
                  >
                    +
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {souls.map(s => (
                    <div
                      key={s.id}
                      style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      <button
                        onClick={() => setCurrentSoulId(s.id)}
                        style={{
                          flex: 1, display: 'flex', alignItems: 'center', gap: '10px',
                          padding: '9px 10px', borderRadius: '10px', border: 'none',
                          background: currentSoulId === s.id ? 'var(--bg-glass-active)' : 'transparent',
                          color: currentSoulId === s.id ? 'var(--accent)' : 'var(--text-main)',
                          textAlign: 'left', cursor: 'pointer', fontSize: '13px',
                        }}
                      >
                        <span style={{ fontSize: '15px' }}>{s.avatar}</span>
                        <span style={{ fontWeight: currentSoulId === s.id ? 600 : 500 }}>{s.name}</span>
                      </button>
                      <button
                        onClick={() => { setEditingSoulId(s.id); setShowSoulEditor(true); }}
                        title="Chỉnh sửza gia sư"
                        style={{
                          background: 'none', border: 'none',
                          color: 'rgba(255,255,255,0.25)', cursor: 'pointer',
                          padding: '6px', borderRadius: '8px', flexShrink: 0,
                          transition: 'color 0.15s',
                        }}
                        onMouseEnter={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.7)')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.25)')}
                      >
                        ✏️
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', letterSpacing: '1px', marginBottom: '12px', textTransform: 'uppercase' }}>Công cụ</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <button
                    onClick={() => setShowDocumentHub(true)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '10px', width: '100%',
                      padding: '10px 12px', borderRadius: '12px', border: 'none',
                      background: 'transparent', color: 'var(--text-main)',
                      textAlign: 'left', cursor: 'pointer', fontSize: '14px'
                    }}
                  >
                    <FileText size={18} color="var(--accent)" /> Tài liệu học tập
                  </button>
                  <button
                    onClick={() => setShowGuided(prev => !prev)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '10px', width: '100%',
                      padding: '10px 12px', borderRadius: '12px', border: 'none',
                      background: showGuided ? 'var(--bg-glass-active)' : 'transparent',
                      color: showGuided ? 'var(--accent)' : 'var(--text-main)',
                      textAlign: 'left', cursor: 'pointer', fontSize: '14px'
                    }}
                  >
                    <span style={{ fontSize: '18px' }}>📚</span> Học dẫn dắt
                  </button>
                </div>
              </div>
            </div>

            <div style={{ paddingTop: '24px', borderTop: '1px solid var(--border-glass)' }}>
              <button style={{ display: 'flex', gap: '12px', alignItems: 'center', background: 'none', border: 'none', color: 'var(--text-dim)' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--accent)' }}></div>
                <span style={{ fontSize: '14px' }}>Hồ sơ người học</span>
              </button>
              <Link
                href="/mobile"
                style={{ display: 'flex', gap: '12px', alignItems: 'center', background: 'none', border: 'none', color: 'var(--accent)', textDecoration: 'none', fontSize: '13px', fontWeight: 600, marginTop: '16px' }}
              >
                <span style={{ fontSize: '16px' }}>📱</span> Bản mobile
              </Link>
            </div>
          </aside>

          {showGuided ? (
            <main className="web-main" style={{ position: 'relative', gridColumn: '2 / 4' }}>
              <header style={{ padding: '20px 32px', display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid var(--border-glass)' }}>
                <button
                  onClick={() => setShowGuided(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-main)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '8px',
                    borderRadius: '50%',
                    marginLeft: '-8px'
                  }}
                  className="hover-bg-glass"
                >
                  <ArrowLeft size={22} />
                </button>
                <div>
                  <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center' }}>
                    Học tập dẫn dắt
                  </h1>
                  <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '2px 0 0' }}>
                    Chia nhỏ tài liệu thành thẻ kiến thức
                  </p>
                </div>
              </header>
              <GuidedWorkspace />
            </main>
          ) : (
          <>
          {/* 2. Main Workspace */}
          <main className="web-main" style={{ position: 'relative' }}>
            <header style={{ padding: '20px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-glass)' }}>
              <div>
                <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>{currentSoul?.name ?? 'Gia sư AI'}</h1>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '4px 0 0' }}>{currentSoul?.description || 'Học tập tương tác và chuyên sâu'}</p>
              </div>
              <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
                <button style={{ background: 'none', border: 'none', color: 'var(--text-dim)' }}><Search size={22} /></button>
                <button style={{ background: 'none', border: 'none', color: 'var(--text-dim)' }}><Bell size={22} /></button>
                <button
                  onClick={() => setShowHistory(prev => !prev)}
                  title="Lịch sử trò chuyện"
                  style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                >
                  <Menu size={22} />
                </button>
                <button
                  onClick={handleNewSession}
                  title="Tạo phiên mới"
                  style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                >
                  <Plus size={22} />
                </button>
                <button
                    onClick={() => { setEditingSoulId(currentSoul?.id ?? null); setShowSoulEditor(true); }}
                    title="Chỉnh sửa gia sư đang hiển thị"
                    style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
                  >
                    <Settings size={22} />
                  </button>
              </div>
            </header>

            <section
              ref={scrollAreaRef}
              className="scroll-area"
              style={{
                padding: '32px',
                position: 'relative'
              }}
            >

              {/* History Dropdown Menu Overlay */}
              <AnimatePresence>
                {showHistory && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    style={{
                      position: 'absolute',
                      top: '80px',
                      left: '32px',
                      width: '280px',
                      background: '#ffffff',
                      border: '1px solid rgba(0, 0, 0, 0.08)',
                      borderRadius: '16px',
                      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                      zIndex: 1000,
                      maxHeight: '380px',
                      overflowY: 'auto',
                      padding: '12px'
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 600, color: '#9ca3af', marginBottom: '8px', paddingLeft: '8px', textTransform: 'uppercase' }}>
                      Lịch sử hội thoại
                    </div>
                    {sessions.length === 0 ? (
                      <div style={{ padding: '12px 8px', color: '#9ca3af', fontSize: '13px', textAlign: 'center' }}>
                        Chưa có hội thoại nào.
                      </div>
                    ) : (
                      sessions.map(s => (
                        <div
                          key={s.id}
                          onClick={() => handleLoadSession(s.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            background: currentSessionId === s.id ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                            transition: 'background 0.2s',
                            marginBottom: '4px'
                          }}
                          onMouseEnter={(e) => { if (currentSessionId !== s.id) e.currentTarget.style.background = 'rgba(0, 0, 0, 0.03)'; }}
                          onMouseLeave={(e) => { if (currentSessionId !== s.id) e.currentTarget.style.background = 'transparent'; }}
                        >
                          <span style={{ fontSize: '13px', color: '#1f2937', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1, paddingRight: '8px' }}>
                            {s.title}
                          </span>
                          <button
                            onClick={(e) => handleDeleteSession(s.id, e)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#9ca3af',
                              cursor: 'pointer',
                              fontSize: '12px',
                              fontWeight: 'bold',
                              display: 'flex',
                              alignItems: 'center',
                              padding: '4px',
                              transition: 'color 0.2s'
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.color = '#9ca3af'; }}
                          >
                            ✕
                          </button>
                        </div>
                      ))
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <div style={{ maxWidth: '800px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <AnimatePresence mode="popLayout">
                  {messages.map((m, idx) => {
                    const isUser = m.role === 'user';
                    const isPairAssistant = !isUser && idx > 0 && messages[idx - 1].role === 'user';
                    const matchedUserMsg = isPairAssistant ? messages[idx - 1] : null;

                    return (
                      <motion.div
                        key={m.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        style={{
                          alignSelf: isUser ? 'flex-end' : 'flex-start',
                          maxWidth: isUser ? '80%' : '100%',
                          width: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: isUser ? 'flex-end' : 'flex-start'
                        }}
                      >
                        {isUser ? (
                          <div style={{
                            padding: '12px 18px',
                            borderRadius: '20px 20px 4px 20px',
                            background: 'rgba(124, 77, 255, 0.1)',
                            border: '1px solid rgba(124, 77, 255, 0.2)',
                            color: 'var(--text-main)',
                            boxShadow: '0 2px 12px rgba(0,0,0,0.06)'
                          }}>
                            {m.content}
                          </div>
                        ) : (
                          <div style={{ width: '100%' }}>
                            {/* 1. Collapsible thinking block */}
                            {m.thinking && (
                              <div style={{ marginBottom: '10px' }}>
                                <button
                                  onClick={() => setIsThinkingExpanded(prev => ({ ...prev, [m.id]: !prev[m.id] }))}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    background: 'transparent',
                                    border: 'none',
                                    color: 'var(--text-dim)',
                                    fontSize: '12px',
                                    cursor: 'pointer',
                                    padding: '4px 0'
                                  }}
                                >
                                  {isThinkingExpanded[m.id] ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                  <span>Xem tiến trình suy nghĩ...</span>
                                </button>
                                {isThinkingExpanded[m.id] && (
                                  <div style={{
                                    padding: '10px 14px',
                                    borderLeft: '2px solid rgba(255,255,255,0.1)',
                                    background: 'rgba(255,255,255,0.02)',
                                    borderRadius: '0 8px 8px 0',
                                    color: 'var(--text-dim)',
                                    fontSize: '13px',
                                    fontStyle: 'italic',
                                    lineHeight: 1.4,
                                    marginTop: '4px',
                                    whiteSpace: 'pre-wrap'
                                  }}>
                                    {m.thinking}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* 2. Response text */}
                            <div style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--text-main)' }}>
                              <MarkdownRenderer content={m.content} />
                            </div>

                            {/* 3. Action icons bar */}
                            {isPairAssistant && matchedUserMsg && (
                              <div style={{ display: 'flex', gap: '14px', marginTop: '10px', opacity: 0.6 }}>
                                <button
                                  onClick={() => handleCopy(m.id, m.content)}
                                  style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                  title="Sao chép câu trả lời"
                                >
                                  {copiedId === m.id ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                                </button>

                                <button
                                  onClick={() => handleRetry(matchedUserMsg.id, m.id, matchedUserMsg.content)}
                                  style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                  title="Làm lại câu trả lời này"
                                >
                                  <RefreshCw size={14} />
                                </button>

                                <button
                                  onClick={() => handleDeletePair(matchedUserMsg.id, m.id)}
                                  style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                  title="Xoá cả cặp hỏi và đáp"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </motion.div>
                    );
                  })}

                  {/* Streaming response / thinking steps */}
                  {isLoading && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      style={{ alignSelf: 'flex-start', width: '100%' }}
                    >
                      <div style={{ width: '100%' }}>
                        {/* Collapsible steps progress */}
                        <div style={{ marginBottom: '10px' }}>
                          <button
                            onClick={() => setIsStreamingThinkingExpanded(prev => !prev)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--text-dim)',
                              fontSize: '12px',
                              cursor: 'pointer',
                              padding: '4px 0'
                            }}
                          >
                            {isStreamingThinkingExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            <span>Xem tiến trình suy nghĩ...</span>
                          </button>
                          
                          {isStreamingThinkingExpanded && (
                            <div style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                              padding: '10px 14px',
                              background: 'rgba(255,255,255,0.02)',
                              borderLeft: '2px solid rgba(255,255,255,0.1)',
                              borderRadius: '0 8px 8px 0',
                              fontSize: '13px',
                              marginTop: '4px'
                            }}>
                              {/* Step 1: Phân tích yêu cầu */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: elapsedSeconds > 2 ? 'var(--text-dim)' : 'var(--text-main)' }}>
                                {elapsedSeconds > 2 ? (
                                  <CheckCircle2 size={14} color="#10b981" />
                                ) : (
                                  <div className="pulse" style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent)' }} />
                                )}
                                <span>Phân tích câu hỏi học thuật</span>
                              </div>

                              {/* Step 2: Đối chiếu ngữ cảnh */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: elapsedSeconds > 4 ? 'var(--text-dim)' : (elapsedSeconds > 2 ? 'var(--text-main)' : 'var(--text-dim)') }}>
                                {elapsedSeconds > 4 ? (
                                  <CheckCircle2 size={14} color="#10b981" />
                                ) : (
                                  elapsedSeconds > 2 ? (
                                    <div className="pulse" style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent)' }} />
                                  ) : (
                                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', border: '1.5px solid var(--text-dim)' }} />
                                  )
                                )}
                                <span>Đối chiếu ngữ cảnh chủ đề</span>
                              </div>

                              {/* Step 3: Suy luận lời giải */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: thinkingText ? 'var(--text-dim)' : (elapsedSeconds > 4 ? 'var(--text-main)' : 'var(--text-dim)') }}>
                                {thinkingText ? (
                                  <CheckCircle2 size={14} color="#10b981" />
                                ) : (
                                  elapsedSeconds > 4 ? (
                                    <div className="pulse" style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent)' }} />
                                  ) : (
                                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', border: '1.5px solid var(--text-dim)' }} />
                                  )
                                )}
                                <span>Suy luận tiến trình giải bài</span>
                              </div>

                              {/* Real-time streamed thinking text details */}
                              {thinkingText && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px', borderTop: '1px dashed rgba(255,255,255,0.06)', paddingTop: '8px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)', fontWeight: 500 }}>
                                    <div className="pulse" style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent)' }} />
                                    <span>Chi tiết tiến trình suy nghĩ:</span>
                                  </div>
                                  <div style={{ color: 'var(--text-dim)', fontStyle: 'italic', lineHeight: 1.4, whiteSpace: 'pre-wrap', paddingLeft: '22px' }}>
                                    {thinkingText}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {webSearchState && <WebSearchSources state={webSearchState} />}

                        {assistantText && (
                          <div style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--text-main)', marginTop: '12px' }}>
                            <MarkdownRenderer content={assistantText} />
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div style={{ height: '20px' }} />
              </div>
            </section>

            <ChatInput onSend={handleSend} mode={mode} isLoading={isLoading} onStop={handleStop} />
          </main>

          {/* 3. Right Contextual Panel */}
          <aside className="web-right-panel">
            <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '24px' }}>Contextual Helper</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <MathAnimator />
            </div>
          </aside>
          </>
          )}
        </div>
      )}
      <SoulEditorModal
        isOpen={showSoulEditor}
        editingId={editingSoulId}
        onClose={() => setShowSoulEditor(false)}
        onSaved={() => { loadSouls(); }}
      />
    </>
  );
}
