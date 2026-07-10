'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Save, GraduationCap, ChevronDown, ChevronUp } from 'lucide-react';

interface SoulEditorModalProps {
  isOpen: boolean;
  editingId?: string | null;
  onClose: () => void;
  onSaved: () => void;
}

const AVATAR_OPTIONS = ['🧑‍🏫', '🤖', '🧠', '📚', '🎓', '⚡', '🎨', '🔬', '🦉', '🌟', '💡', '🏆'];

const PROMPT_PRESETS = [
  { label: 'Chuyên sâu', value: 'Bạn là Gia sư Chuyên sâu. Trả lời trực diện, khoa học, phân tích đa chiều với độ chính xác cao nhất.' },
  { label: 'Minh họa',   value: 'Bạn là Nhà Minh họa. Giải thích mọi thứ bằng ví dụ trực quan, sơ đồ và hình ảnh thực tế.' },
  { label: 'Động lực',   value: 'Bạn là Huấn luyện viên học tập đầy năng lượng. Động viên người học và chia nhỏ kiến thức thành các bước dễ thực hiện.' },
  { label: 'Socratic',   value: 'Bạn là Gia sư Socratic. Không trả lời thẳng — đặt câu hỏi gợi mở để người học tự khám phá đáp án.' },
];

function buildMarkdown(name: string, id: string, prompt: string, description: string, avatar: string, body: string): string {
  const safeId = id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'new-soul';
  return `---
id: ${safeId}
name: ${name}
system_prompt: "${prompt.replace(/"/g, '\\"')}"
memory_path: ${safeId}/memory.json
avatar: ${avatar}
description: "${description.replace(/"/g, '\\"')}"
---

# ${name}

${body || 'Mô tả chi tiết tính cách và phong cách giảng dạy của gia sư ở đây.'}`;
}

export default function SoulEditorModal({ isOpen, editingId, onClose, onSaved }: SoulEditorModalProps) {
  const [name, setName]               = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [avatar, setAvatar]           = useState('🧑‍🏫');
  const [body, setBody]               = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [rawMarkdown, setRawMarkdown] = useState('');
  const [useRaw, setUseRaw]           = useState(false);
  const [busy, setBusy]               = useState(false);
  const [error, setError]             = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingId) {
      fetch('/api/souls')
        .then(r => r.json())
        .then((data: any[]) => {
          const soul = data.find(s => s.id === editingId);
          if (!soul) return;
          setName(soul.name || '');
          setDescription(soul.description || '');
          setSystemPrompt(soul.system_prompt || '');
          setAvatar(soul.avatar || '🧑‍🏫');
          setBody('');
          setRawMarkdown(soul.markdown || '');
        })
        .catch(() => {});
    } else {
      setName(''); setDescription(''); setSystemPrompt('');
      setAvatar('🧑‍🏫'); setBody(''); setRawMarkdown('');
      setUseRaw(false); setShowAdvanced(false);
    }
  }, [isOpen, editingId]);

  const handleSave = async () => {
    if (busy) return;
    const trimName   = name.trim();
    const trimPrompt = systemPrompt.trim();
    if (!trimName)   { setError('Vui lòng nhập tên gia sư.'); return; }
    if (!trimPrompt) { setError('Vui lòng nhập mô tả tính cách (system prompt).'); return; }

    setBusy(true); setError('');
    try {
      const id = editingId || trimName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || `soul-${Date.now()}`;
      const markdown = useRaw && rawMarkdown.trim()
        ? rawMarkdown
        : buildMarkdown(trimName, id, trimPrompt, description.trim(), avatar, body.trim());

      const url    = editingId ? `/api/souls/${encodeURIComponent(editingId)}` : '/api/souls';
      const method = editingId ? 'PUT' : 'POST';
      const body_  = editingId ? { markdown } : { id, name: trimName, markdown };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body_),
      });

      if (res.ok) { onSaved(); onClose(); }
      else {
        const data = await res.json().catch(() => ({}));
        setError(data?.error || `Lỗi ${res.status}`);
      }
    } catch (e: any) {
      setError(e?.message || 'Lỗi không xác định');
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleSave();
  };

  /* ─────────────────── styles ─────────────────── */
  const inputBase: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box',
    padding: '10px 14px',
    borderRadius: '10px',
    border: '1.5px solid #e2e8f0',
    background: '#fff',
    color: '#111827',
    fontSize: '14px',
    outline: 'none',
    fontFamily: 'inherit',
  };
  const label: React.CSSProperties = {
    display: 'block',
    fontSize: '11px', fontWeight: 700,
    color: '#6b7280',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    marginBottom: '6px',
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/*
           * The backdrop IS the centering container.
           * Using flexbox here avoids the Framer Motion transform conflict
           * that happens when `transform: translate(-50%,-50%)` is set on the
           * same element that framer is animating via its own transform matrix.
           */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            style={{
              position: 'fixed', inset: 0,
              background: 'rgba(15,15,30,0.65)',
              backdropFilter: 'blur(5px)',
              zIndex: 500,
              /* centering */
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
            }}
          >
            {/* Stop click-through to backdrop */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={e => e.stopPropagation()}
              onKeyDown={handleKeyDown}
              style={{
                width: '100%',
                maxWidth: '860px',
                maxHeight: 'calc(100vh - 40px)',
                overflowY: 'auto',
                background: '#ffffff',
                borderRadius: '20px',
                boxShadow: '0 24px 80px rgba(0,0,0,0.25), 0 4px 24px rgba(0,0,0,0.1)',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* ── Header ── */}
              <div style={{
                padding: '24px 28px 18px',
                borderBottom: '1px solid #f1f5f9',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                flexShrink: 0,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div style={{
                    width: '44px', height: '44px', borderRadius: '14px',
                    background: 'linear-gradient(135deg, #7c4dff, #448aff)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <GraduationCap size={22} color="white" />
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 700, color: '#111827' }}>
                      {editingId ? 'Chỉnh sửa Gia sư' : 'Tạo Gia sư mới'}
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#6b7280' }}>
                      {editingId ? `ID: ${editingId}` : 'Định nghĩa tính cách và phong cách giảng dạy'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  style={{
                    background: '#f8fafc', border: '1px solid #e2e8f0',
                    borderRadius: '10px', padding: '7px', cursor: 'pointer',
                    color: '#6b7280', display: 'flex', transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#f1f5f9')}
                  onMouseLeave={e => (e.currentTarget.style.background = '#f8fafc')}
                >
                  <X size={18} />
                </button>
              </div>

              {/* ── Body ── */}
              <div style={{ padding: '24px 28px', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>

                {/* Row 1: Avatar + Name / Description */}
                <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start' }}>
                  {/* Avatar picker */}
                  <div style={{ flexShrink: 0 }}>
                    <span style={label}>Avatar</span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 36px)', gap: '5px' }}>
                      {AVATAR_OPTIONS.map(emoji => (
                        <button
                          key={emoji}
                          onClick={() => setAvatar(emoji)}
                          style={{
                            width: '36px', height: '36px', fontSize: '18px',
                            borderRadius: '8px', border: 'none', cursor: 'pointer',
                            background: avatar === emoji ? '#ede9fe' : '#f8fafc',
                            boxShadow: avatar === emoji ? '0 0 0 2px #7c4dff' : '0 0 0 1px #e2e8f0',
                            transition: 'all 0.12s',
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Name + Description */}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <span style={label}>Tên gia sư <span style={{ color: '#ef4444' }}>*</span></span>
                      <input
                        value={name}
                        onChange={e => setName(e.target.value)}
                        disabled={!!editingId}
                        placeholder="VD: Gia sư Toán cao cấp, Người dạy Văn học..."
                        style={{ ...inputBase, fontSize: '15px', fontWeight: 600, opacity: editingId ? 0.55 : 1 }}
                        onFocus={e => { e.currentTarget.style.borderColor = '#7c4dff'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(124,77,255,0.12)'; }}
                        onBlur={e => { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.boxShadow = 'none'; }}
                      />
                      {editingId && <p style={{ margin: '4px 0 0', fontSize: '11px', color: '#9ca3af' }}>ID không thể thay đổi sau khi tạo.</p>}
                    </div>
                    <div>
                      <span style={label}>Mô tả ngắn (hiển thị sidebar)</span>
                      <input
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        placeholder="VD: Giải thích chuyên sâu, phân tích đa chiều..."
                        style={inputBase}
                        onFocus={e => { e.currentTarget.style.borderColor = '#7c4dff'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(124,77,255,0.12)'; }}
                        onBlur={e => { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.boxShadow = 'none'; }}
                      />
                    </div>
                  </div>
                </div>

                {/* Row 2: System Prompt */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ ...label, marginBottom: 0 }}>
                      Tính cách / System Prompt <span style={{ color: '#ef4444' }}>*</span>
                    </span>
                    <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', color: '#9ca3af', marginRight: '2px' }}>Mẫu nhanh:</span>
                      {PROMPT_PRESETS.map(p => (
                        <button
                          key={p.label}
                          onClick={() => setSystemPrompt(p.value)}
                          style={{
                            padding: '3px 10px', borderRadius: '20px',
                            border: '1px solid #e2e8f0',
                            background: '#f8fafc', color: '#374151',
                            fontSize: '11px', cursor: 'pointer', transition: 'all 0.12s',
                          }}
                          onMouseEnter={e => { e.currentTarget.style.background = '#ede9fe'; e.currentTarget.style.borderColor = '#7c4dff'; e.currentTarget.style.color = '#5b21b6'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.color = '#374151'; }}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    value={systemPrompt}
                    onChange={e => setSystemPrompt(e.target.value)}
                    placeholder="Mô tả chi tiết vai trò, phong cách, quy tắc phản hồi của gia sư này. AI sẽ tuân theo hướng dẫn bạn viết ở đây."
                    rows={6}
                    style={{
                      ...inputBase,
                      minHeight: '150px', resize: 'vertical',
                      lineHeight: 1.7,
                      color: '#111827',
                    }}
                    onFocus={e => { e.currentTarget.style.borderColor = '#7c4dff'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(124,77,255,0.12)'; }}
                    onBlur={e => { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.boxShadow = 'none'; }}
                  />
                </div>

                {/* Row 3: Advanced (collapsible) */}
                <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
                  <button
                    onClick={() => setShowAdvanced(v => !v)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      background: 'none', border: 'none', color: '#6b7280',
                      cursor: 'pointer', padding: 0, fontSize: '13px', fontWeight: 500,
                    }}
                  >
                    {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    Nâng cao: Soạn tệp tính cách (.md) thủ công
                  </button>

                  <AnimatePresence>
                    {showAdvanced && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        style={{ overflow: 'hidden', marginTop: '12px' }}
                      >
                        <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', justifyContent: 'flex-end' }}>
                          <button onClick={() => setUseRaw(false)} style={toggleBtn(!useRaw)}>Dùng form trên</button>
                          <button
                            onClick={() => {
                              setUseRaw(true);
                              if (!rawMarkdown.trim()) {
                                const id = editingId || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'new-soul';
                                setRawMarkdown(buildMarkdown(name, id, systemPrompt, description, avatar, body));
                              }
                            }}
                            style={toggleBtn(useRaw)}
                          >Chỉnh sửa raw markdown</button>
                        </div>
                        {useRaw ? (
                          <textarea
                            value={rawMarkdown}
                            onChange={e => setRawMarkdown(e.target.value)}
                            rows={12}
                            style={{
                              ...inputBase,
                              fontFamily: "'Fira Code', 'Courier New', monospace",
                              fontSize: '13px', minHeight: '260px', resize: 'vertical',
                              lineHeight: 1.6, color: '#111827', background: '#fff',
                            }}
                          />
                        ) : (
                          <textarea
                            value={body}
                            onChange={e => setBody(e.target.value)}
                            placeholder="Phần body Markdown: Mô tả tự do về gia sư..."
                            rows={5}
                            style={{ ...inputBase, resize: 'vertical', lineHeight: 1.7, color: '#111827' }}
                          />
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Error */}
                {error && (
                  <div style={{
                    padding: '10px 14px', borderRadius: '10px',
                    background: '#fef2f2', border: '1px solid #fecaca',
                    color: '#b91c1c', fontSize: '13px',
                  }}>
                    {error}
                  </div>
                )}
              </div>

              {/* ── Footer ── */}
              <div style={{
                padding: '16px 28px 22px',
                borderTop: '1px solid #f1f5f9',
                display: 'flex', gap: '10px', alignItems: 'center', justifyContent: 'flex-end',
                flexShrink: 0,
              }}>
                <span style={{ fontSize: '12px', color: '#9ca3af', marginRight: 'auto' }}>⌘ + Enter để lưu nhanh</span>
                <button
                  onClick={onClose}
                  style={{
                    padding: '9px 22px', borderRadius: '10px',
                    border: '1.5px solid #e2e8f0',
                    background: '#fff', color: '#374151',
                    fontSize: '14px', cursor: 'pointer', transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = '#fff'; }}
                >
                  Huỷ
                </button>
                <button
                  onClick={handleSave}
                  disabled={busy}
                  style={{
                    padding: '9px 26px', borderRadius: '10px', border: 'none',
                    background: busy ? '#c4b5fd' : 'linear-gradient(135deg, #7c4dff, #448aff)',
                    color: 'white', fontSize: '14px', fontWeight: 600,
                    cursor: busy ? 'not-allowed' : 'pointer',
                    display: 'flex', alignItems: 'center', gap: '7px',
                    boxShadow: busy ? 'none' : '0 4px 14px rgba(124,77,255,0.35)',
                    transition: 'all 0.15s',
                  }}
                >
                  <Save size={15} />
                  {busy ? 'Đang lưu...' : editingId ? 'Cập nhật' : 'Tạo Gia sư'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function toggleBtn(active: boolean): React.CSSProperties {
  return {
    padding: '4px 12px', borderRadius: '20px',
    border: `1.5px solid ${active ? '#7c4dff' : '#e2e8f0'}`,
    background: active ? '#ede9fe' : '#f8fafc',
    color: active ? '#5b21b6' : '#6b7280',
    fontSize: '11px', cursor: 'pointer',
    fontWeight: active ? 600 : 400,
    transition: 'all 0.12s',
  };
}
