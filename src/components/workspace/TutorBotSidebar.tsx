'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Book, Plus, GraduationCap, X, Trash2, Pencil } from 'lucide-react';
import MarkdownEditor from '@/components/guided/MarkdownEditor';

interface SoulSummary {
  id: string;
  name: string;
  avatar?: string;
  description?: string;
}

interface TutorBotSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
}

/** Build a default markdown document for a brand-new soul. */
function buildDefaultMarkdown(name: string, prompt: string): string {
  return `---
id: ${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'new-soul'}
name: ${name}
system_prompt: ${prompt}
memory_path: memory.json
avatar: 🧑‍🏫
description: ${name}
---

# ${name}

Mô tả tính cách gia sư ở đây. Phần trên là **frontmatter** (thông tin máy đọc),
phần dưới là nội dung Markdown do bạn biên soạn.`;
}

export default function TutorBotSidebar({ isOpen, onClose, onSelect }: TutorBotSidebarProps) {
  const [souls, setSouls] = useState<SoulSummary[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [markdown, setMarkdown] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSouls = async () => {
    try {
      const res = await fetch('/api/souls');
      if (res.ok) {
        const data = (await res.json()) as SoulSummary[];
        setSouls(data);
      }
    } catch (err) {
      console.error('Failed to load souls:', err);
    }
  };

  useEffect(() => {
    if (isOpen) loadSouls();
  }, [isOpen]);

  const resetForm = () => {
    setShowCreate(false);
    setEditingId(null);
    setNewName('');
    setNewPrompt('');
    setMarkdown('');
  };

  const openCreate = () => {
    setEditingId(null);
    setNewName('');
    setNewPrompt('');
    setMarkdown('');
    setShowCreate(true);
  };

  const openEdit = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setBusy(true);
    try {
      const res = await fetch('/api/souls');
      if (!res.ok) return;
      const data = (await res.json()) as any[];
      const soul = data.find((s) => s.id === id);
      const md =
        soul?.markdown ||
        buildDefaultMarkdown(soul?.name ?? id, soul?.system_prompt ?? '');
      setEditingId(id);
      setShowCreate(true);
      setNewName(soul?.name ?? '');
      setNewPrompt(soul?.system_prompt ?? '');
      setMarkdown(md);
    } catch (err) {
      console.error('Failed to load soul for edit:', err);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    const name = newName.trim();
    const prompt = newPrompt.trim();
    if (!name || !prompt || busy) return;
    setBusy(true);
    try {
      const doc = markdown && markdown.trim() ? markdown : buildDefaultMarkdown(name, prompt);
      if (editingId) {
        const res = await fetch(`/api/souls/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ markdown: doc })
        });
        if (res.ok) {
          resetForm();
          await loadSouls();
        }
      } else {
        // Derive a safe id from the name; the server enforces uniqueness.
        const id = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || `soul-${Date.now()}`;
        const res = await fetch('/api/souls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, name, markdown: doc })
        });
        if (res.ok) {
          resetForm();
          await loadSouls();
        }
      }
    } catch (err) {
      console.error('Failed to save soul:', err);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/souls/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) await loadSouls();
    } catch (err) {
      console.error('Failed to delete soul:', err);
    }
  };

  return (
    <motion.div
      initial={{ x: '-100%' }}
      animate={{ x: isOpen ? 0 : '-100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        bottom: 0,
        width: '300px',
        background: 'var(--bg-dark)',
        zIndex: 200,
        padding: '24px',
        borderRight: '1px solid var(--border-glass)',
        boxShadow: '20px 0 50px rgba(0,0,0,0.5)',
        overflowY: 'auto'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <GraduationCap size={24} color="var(--accent)"/>
          Gia sư AI
        </h2>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-dim)' }}><X size={24}/></button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p style={{ fontSize: '12px', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Chọn phong cách học</p>

        {!showCreate && souls.map((soul) => (
          <div
            key={soul.id}
            style={{
              padding: '16px',
              borderRadius: '16px',
              background: 'var(--bg-glass)',
              border: '1px solid var(--border-glass)',
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              textAlign: 'left',
              cursor: 'pointer'
            }}
            onClick={() => { onSelect(soul.id); onClose(); }}
          >
            <span style={{ fontSize: '24px' }}>{soul.avatar || '🧑‍🏫'}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'white' }}>{soul.name}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{soul.description}</div>
            </div>
            <button
              onClick={(e) => openEdit(e, soul.id)}
              style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
              title="Chỉnh sửa gia sư"
            >
              <Pencil size={15}/>
            </button>
            <button
              onClick={(e) => handleDelete(e, soul.id)}
              style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
              title="Xoá gia sư"
            >
              <Trash2 size={16}/>
            </button>
          </div>
        ))}

        {showCreate ? (
          <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--bg-glass)', border: '1px solid var(--border-glass)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Tên gia sư"
              disabled={!!editingId}
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-glass)', background: 'var(--bg-dark)', color: 'white', fontSize: '13px' }}
            />
            <textarea
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              placeholder="Tóm tắt tính cách (system prompt)"
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-glass)', background: 'var(--bg-dark)', color: 'white', fontSize: '13px', minHeight: '56px', resize: 'vertical' }}
            />
            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Soạn thảo tệp tính cách (.md):</div>
            <div style={{ height: '320px', overflow: 'hidden', borderRadius: '8px' }}>
              <MarkdownEditor value={markdown} onChange={setMarkdown} />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleSave}
                disabled={busy}
                style={{ flex: 1, padding: '8px', borderRadius: '8px', background: 'var(--accent)', border: 'none', color: 'white', fontSize: '13px', cursor: 'pointer' }}
              >
                {busy ? 'Đang lưu...' : editingId ? 'Cập nhật' : 'Lưu'}
              </button>
              <button
                onClick={resetForm}
                style={{ padding: '8px 12px', borderRadius: '8px', background: 'none', border: '1px solid var(--border-glass)', color: 'var(--text-dim)', fontSize: '13px', cursor: 'pointer' }}
              >
                Huỷ
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={openCreate}
            style={{
              marginTop: '8px',
              padding: '12px',
              borderRadius: '12px',
              background: 'none',
              border: '1px dashed var(--border-glass)',
              color: 'var(--text-dim)',
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}
          >
            <Plus size={16}/>
            Tạo Gia sư mới
          </button>
        )}
      </div>
    </motion.div>
  );
}
