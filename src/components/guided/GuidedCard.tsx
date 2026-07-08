'use client';

import React, { useState, useRef } from 'react';
import { MessageCircle, Send, X, Loader2, ChevronDown } from 'lucide-react';
import MermaidRenderer from '@/components/chat/MermaidRenderer';
import MarkdownRenderer from '@/components/chat/MarkdownRenderer';
import { aiService } from '@/services/ai.service';
import { SOUL_TEMPLATES } from '@/lib/agents/templates';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

interface GuidedCardProps {
  point: {
    id: string;
    title: string;
    summary: string;
    keyPoints: string[];
    mermaid?: string;
  };
  soulId?: string;
}

export default function GuidedCard({ point, soulId }: GuidedCardProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const cardContext = [point.title, point.summary, ...(point.keyPoints || [])].join('\n');

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  const handleSendChat = async () => {
    const content = input.trim();
    if (!content || isLoading) return;

    const userMsg: ChatMessage = { id: Date.now(), role: 'user', content };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput('');
    setIsLoading(true);

    const controller = new AbortController();
    setAbortController(controller);

    // Build messages for the LLM, attaching only this card's context.
    // `updated` already includes the latest user message, so no duplicate needed.
    const payloadMessages = updated.map(m => ({ role: m.role, content: m.content }));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: payloadMessages,
          mode: 'chat',
          soulId: soulId || SOUL_TEMPLATES[0].id,
          cardContext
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
                const cleanContent = streamedResponse.replace(/<think>[\s\S]*?(<\/think>|$)/, '').trim();
                setMessages(prev => {
                  const last = prev[prev.length - 1];
                  if (last && last.role === 'assistant') {
                    return [...prev.slice(0, -1), { ...last, content: cleanContent }];
                  }
                  return [...prev, { id: Date.now(), role: 'assistant', content: cleanContent }];
                });
              }
            } catch (e) {
              // ignore partial json parse errors
            }
          }
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('Guided card chat error:', err);
        setMessages(prev => [...prev, { id: Date.now(), role: 'assistant', content: 'Lỗi kết nối AI.' }]);
      }
    } finally {
      setIsLoading(false);
      setAbortController(null);
      setTimeout(scrollToBottom, 50);
    }
  };

  return (
    <div
      style={{
        background: 'var(--bg-card)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid var(--border-glass)',
        borderRadius: 'var(--radius-lg)',
        padding: '20px',
        boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08)',
        marginBottom: '4px'
      }}
    >
      <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 10px' }}>
        {point.title}
      </h3>

      <div style={{ fontSize: '14px', lineHeight: 1.6, color: 'var(--text-main)', margin: '0 0 12px' }}>
        <MarkdownRenderer content={point.summary} />
      </div>

      {point.keyPoints && point.keyPoints.length > 0 && (
        <ul style={{ margin: '0 0 12px', paddingLeft: '20px', color: 'var(--text-main)' }}>
          {point.keyPoints.map((kp, i) => (
            <li key={i} style={{ fontSize: '14px', lineHeight: 1.55, marginBottom: '4px' }}>
              <MarkdownRenderer content={kp} />
            </li>
          ))}
        </ul>
      )}

      {point.mermaid && <MermaidRenderer chart={point.mermaid} />}

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
        <button
          onClick={() => setChatOpen(prev => !prev)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: chatOpen ? 'var(--accent)' : 'var(--bg-glass)',
            color: chatOpen ? 'white' : 'var(--accent)',
            border: '1px solid var(--border-glass)',
            borderRadius: '9999px',
            padding: '8px 14px',
            fontSize: '13px',
            fontWeight: 600
          }}
        >
          {chatOpen ? <ChevronDown size={14} /> : <MessageCircle size={14} />}
          {chatOpen ? 'Đóng chat' : 'Chat'}
        </button>
      </div>

      {chatOpen && (
        <div style={{
          marginTop: '12px',
          borderTop: '1px solid var(--border-glass)',
          paddingTop: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}>
          <div
            ref={scrollRef}
            style={{
              maxHeight: '260px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              scrollBehavior: 'smooth',
              paddingRight: '4px'
            }}
          >
            {messages.length === 0 && (
              <p style={{ fontSize: '13px', color: 'var(--text-dim)', fontStyle: 'italic', margin: 0 }}>
                Hỏi đôi điều về thẻ này — AI chỉ trả lời dựa trên kiến thức của thẻ.
              </p>
            )}
            {messages.map(m => (
              <div
                key={m.id}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '88%',
                  padding: '10px 14px',
                  borderRadius: m.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  background: m.role === 'user' ? 'var(--accent)' : 'rgba(0,0,0,0.04)',
                  color: m.role === 'user' ? 'white' : 'var(--text-main)',
                  fontSize: '14px',
                  lineHeight: 1.55
                }}
              >
                {m.role === 'user' ? (
                  <span>{m.content}</span>
                ) : (
                  <MarkdownRenderer content={m.content} />
                )}
              </div>
            ))}

            {isLoading && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-dim)', fontSize: '13px' }}>
                <Loader2 size={14} className="spin" style={{ animation: 'spin 1s linear infinite' }} />
                <span>Đang suy nghĩ...</span>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
              placeholder="Hỏi về thẻ này..."
              style={{
                flex: 1,
                padding: '10px 14px',
                borderRadius: '14px',
                border: '1px solid var(--border-glass)',
                background: 'var(--bg-glass)',
                color: 'var(--text-main)',
                fontSize: '14px',
                outline: 'none'
              }}
            />
            <button
              onClick={handleSendChat}
              disabled={isLoading || !input.trim()}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'var(--accent)',
                border: 'none',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: isLoading || !input.trim() ? 0.5 : 1
              }}
            >
              <Send size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
