'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, User, Bell, Menu, Copy, RefreshCw, Trash2, ChevronDown, ChevronUp, Check, CheckCircle2, Plus } from 'lucide-react';
import ModeSelector from '@/components/chat/ModeSelector';
import ChatInput from '@/components/chat/ChatInput';
import MathAnimator from '@/components/workspace/MathAnimator';
import TutorBotSidebar from '@/components/workspace/TutorBotSidebar';
import MarkdownRenderer from '@/components/chat/MarkdownRenderer';
import WebSearchSources, { WebSearchState } from '@/components/chat/WebSearchSources';
import DeepSolveFlow from '@/components/chat/DeepSolveFlow';
import type { DeepSolveResult } from '@/services/deep-solve.service';

interface SoulSummary {
  id: string;
  name: string;
  avatar?: string;
  description?: string;
}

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

export default function Home() {
  const [mode, setMode] = useState('chat');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [souls, setSouls] = useState<SoulSummary[]>([]);
  const [currentSoulId, setCurrentSoulId] = useState<string | null>(null);
  
  // Database active session state
  const [currentSessionId, setCurrentSessionId] = useState<number | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);

  // Streaming and abort states
  const [isLoading, setIsLoading] = useState(false);
  const [thinkingText, setThinkingText] = useState('');
  const [assistantText, setAssistantText] = useState('');
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  
  // Copy state feedback
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Deep Solve streaming state (4-step pipeline + citations)
  const [deepSolveResult, setDeepSolveResult] = useState<Partial<DeepSolveResult> | null>(null);
  const [deepSolveActiveStep, setDeepSolveActiveStep] = useState<number>(-1);

  // Collapsible thinking states for previous assistant messages
  const [isThinkingExpanded, setIsThinkingExpanded] = useState<Record<number, boolean>>({});
  const [isStreamingThinkingExpanded, setIsStreamingThinkingExpanded] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Web search state (drives the Sources panel above the assistant bubble)
  const [webSearchState, setWebSearchState] = useState<WebSearchState | null>(null);
  const pendingWebSearchRef = useRef<{ query: string } | null>(null);

  useEffect(() => {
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
      case 'deep-solve':
        return [{ id: 1, role: 'assistant', content: 'Nhập một bài toán khó, tôi sẽ giải qua quy trình Deep Solve: Lập kế hoạch → Điều tra → Giải quyết → Xác minh. Mỗi bước đều đính kèm nguồn trích dẫn.' }];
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
    setDeepSolveResult(null);
    setDeepSolveActiveStep(-1);
  };

  // Load message history of a selected session
  const handleLoadSession = async (sessionId: number) => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/messages`);
      if (res.ok) {
        const data = await res.json();
        // Fallback to default greeting if no messages saved yet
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

  // Delete a session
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

  // Stop/Abort current stream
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

  const handleSend = async (content: string, projectId: number | null, documentId: number | null, topicId: number | null = null) => {
    let activeSessionId = currentSessionId;

    // Create session in DB if it is a new session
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
        console.error('Failed to auto-create session:', err);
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
      if (mode === 'deep-solve') {
        await runDeepSolveStream(content, activeSessionId, controller.signal);
      } else {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages,
          mode,
          soulId: currentSoul.id,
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

                // Real-time parsing of <think> tags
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
              // Ignore partial JSON parse errors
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
          { projectId, documentId, topicId, activeSessionId, soulId: currentSoul?.id }
        );
      } else {
        // Re-load messages from DB to synchronize actual database IDs and state
        if (activeSessionId) {
          await handleLoadSession(activeSessionId);
        }
      }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('Streaming aborted by user.');
        // If aborted, fetch the partial messages saved in database to synchronize UI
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

  // Copy assistant response text to clipboard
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

    // Build the follow-up prompt: original history + a hidden user message with
    // the web results, asking the LLM to answer with citations.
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
          soulId: ctx?.soulId ?? currentSoul?.id,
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

  /**
   * Drive the Deep Solve streaming flow:
   * - reset the 4-step UI state
   * - POST to /api/deep-solve
   * - accumulate each completed step (with citations) into state
   */
  const runDeepSolveStream = async (
    problem: string,
    activeSessionId: number | null,
    signal: AbortSignal
  ) => {
    setDeepSolveResult(null);
    setDeepSolveActiveStep(0);

    const res = await fetch('/api/deep-solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problem,
        mode: 'deep-solve',
        sessionId: activeSessionId,
      }),
      signal,
    });

    if (!res.ok) throw new Error('Deep Solve stream failed');

    const reader = res.body?.getReader();
    const decoder = new TextDecoder('utf-8');
    if (!reader) return;

    let buffer = '';
    let accumulated: Partial<DeepSolveResult> = {};
    const stepIndex: Record<string, number> = {
      plan: 0,
      investigate: 1,
      solve: 2,
      verify: 3,
    };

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
          if (parsed.step) {
            const step = parsed.step;
            accumulated = { ...accumulated, [step.step]: step };
            setDeepSolveResult({ ...accumulated });
            setDeepSolveActiveStep(stepIndex[step.step] + 1);
          }
        } catch {
          // Ignore partial parses
        }
      }
    }

    setDeepSolveActiveStep(-1);
    if (activeSessionId) {
      await handleLoadSession(activeSessionId);
    }
  };

  // Delete Q&A pair (user message & assistant message)
  const handleDeletePair = async (userMsgId: number, assistantMsgId: number) => {
    if (!currentSessionId) {
      // Local only session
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
      console.error('Failed to delete Q&A pair:', err);
    }
  };

  // Retry/Regenerate last prompt
  const handleRetry = async (userMsgId: number, assistantMsgId: number, promptContent: string) => {
    // 1. Delete current pair from database and UI
    await handleDeletePair(userMsgId, assistantMsgId);
    
    // 2. Re-send the prompt content with the current selected context parameters
    handleSend(promptContent, null, null);
  };

  return (
    <>
      <TutorBotSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onSelect={(id) => setCurrentSoulId(id)}
      />

      <header className="glass" style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        padding: '12px 16px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button 
            onClick={() => setIsSidebarOpen(true)}
            style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
          >
            <Menu size={24}/>
          </button>
          <div style={{ 
            width: '40px', 
            height: '40px', 
            borderRadius: '12px', 
            background: 'linear-gradient(135deg, var(--accent), var(--secondary))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '20px'
          }}>
            {currentSoul?.avatar || '🧑‍🏫'}
          </div>
          <div>
            <h1 style={{ fontSize: '15px', fontWeight: 700 }}>{currentSoul?.name || 'Gia sư AI'}</h1>
            <p style={{ fontSize: '10px', color: 'var(--text-dim)' }}>Gia sư Trực tuyến</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <Link
            href="/mobile"
            title="Bản mobile Học dẫn dắt"
            style={{ background: 'none', border: 'none', color: 'var(--accent)', display: 'flex', alignItems: 'center', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
          >
            📱 Bản mobile
          </Link>
          <Link
            href="/guided"
            title="Học dẫn dắt"
            style={{ background: 'none', border: 'none', color: 'var(--accent)', display: 'flex', alignItems: 'center', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
          >
            📚 Học dẫn dắt
          </Link>
          <Link
            href="/co-writer"
            title="Đồng sáng tác"
            style={{ background: 'none', border: 'none', color: 'var(--accent)', display: 'flex', alignItems: 'center', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
          >
            ✍️ Đồng sáng tác
          </Link>
          <Link
            href="/living-book"
            title="Sách tương tác"
            style={{ background: 'none', border: 'none', color: 'var(--accent)', display: 'flex', alignItems: 'center', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
          >
            📖 Sách tương tác
          </Link>
          <button
            onClick={() => setShowHistory(prev => !prev)}
            title="Lịch sử trò chuyện"
            style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
          >
            <Menu size={20}/>
          </button>
          <button
            onClick={handleNewSession}
            title="Tạo phiên mới"
            style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
          >
            <Plus size={20}/>
          </button>
          <button style={{ background: 'none', border: 'none', color: 'var(--text-dim)' }}><Bell size={20}/></button>
          <button style={{ background: 'none', border: 'none', color: 'var(--text-dim)' }}><User size={20}/></button>
        </div>
      </header>

      <main className="scroll-area" style={{ position: 'relative' }}>

        {/* History Dropdown Menu Overlay */}
        <AnimatePresence>
          {showHistory && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              style={{
                position: 'absolute',
                top: '56px',
                left: '16px',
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Main Content Area */}
          <AnimatePresence mode="wait">
            {mode === 'animator' ? (
              <motion.div key="animator" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <MathAnimator />
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* Chat Messages History */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', marginTop: '12px' }}>
            {/* Deep Solve 4-step cycle UI (Task 6) */}
            {mode === 'deep-solve' && (
              <DeepSolveFlow result={deepSolveResult} activeStep={deepSolveActiveStep} />
            )}

            <AnimatePresence>
              {messages.map((m, idx) => {
                const isUser = m.role === 'user';
                // Pair Q&A matching to allow delete pair & retry
                const nextMsg = messages[idx + 1];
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
                    {/* User Prompt Message Bubble */}
                    {isUser ? (
                      <div 
                        style={{
                          padding: '12px 18px',
                          borderRadius: '18px 18px 4px 18px',
                          background: 'var(--accent)',
                          color: 'white',
                          fontSize: '15px',
                          lineHeight: 1.5,
                          boxShadow: 'var(--shadow-glow)'
                        }}
                      >
                        {m.content}
                      </div>
                    ) : (
                      /* Assistant Tutor Message Layout (Gemini style) */
                      <div style={{ width: '100%', paddingLeft: '8px' }}>
                        
                        {/* 1. Thinking Process Block */}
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

                        {/* 2. Actual response Markdown body */}
                        <div style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--text-main)' }}>
                          <MarkdownRenderer content={m.content} />
                        </div>

                        {/* 3. Action Icons Bar */}
                        {isPairAssistant && matchedUserMsg && (
                          <div style={{ display: 'flex', gap: '14px', marginTop: '10px', opacity: 0.6 }}>
                            {/* Copy button */}
                            <button
                              onClick={() => handleCopy(m.id, m.content)}
                              style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                              title="Sao chép câu trả lời"
                            >
                              {copiedId === m.id ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                            </button>

                            {/* Retry/Regenerate button */}
                            <button
                              onClick={() => handleRetry(matchedUserMsg.id, m.id, matchedUserMsg.content)}
                              style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                              title="Làm lại câu trả lời này"
                            >
                              <RefreshCw size={14} />
                            </button>

                            {/* Delete Q&A pair button */}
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

              {/* Streaming placeholder message / thinking steps */}
              {isLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  style={{ alignSelf: 'flex-start', width: '100%' }}
                >
                  <div style={{ width: '100%', paddingLeft: '8px' }}>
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

                    {/* Web search sources panel (shown when the LLM triggered a search) */}
                    {webSearchState && <WebSearchSources state={webSearchState} />}

                    {/* Streaming Assistant reply content */}
                    {assistantText && (
                      <div style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--text-main)', marginTop: '12px' }}>
                        <MarkdownRenderer content={assistantText} />
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      <ChatInput onSend={handleSend} mode={mode} isLoading={isLoading} onStop={handleStop} />
    </>
  );
}
