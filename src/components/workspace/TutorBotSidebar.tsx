'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Book, Plus, GraduationCap, X } from 'lucide-react';
import { SOUL_TEMPLATES } from '@/lib/agents/templates';

interface TutorBotSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export default function TutorBotSidebar({ isOpen, onClose, onSelect }: TutorBotSidebarProps) {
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
        width: '280px',
        background: 'var(--bg-dark)',
        zIndex: 200,
        padding: '24px',
        borderRight: '1px solid var(--border-glass)',
        boxShadow: '20px 0 50px rgba(0,0,0,0.5)'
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
        
        {SOUL_TEMPLATES.map((soul) => (
          <button 
            key={soul.id}
            onClick={() => { onSelect(soul.id); onClose(); }}
            style={{
              padding: '16px',
              borderRadius: '16px',
              background: 'var(--bg-glass)',
              border: '1px solid var(--border-glass)',
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              textAlign: 'left'
            }}
          >
            <span style={{ fontSize: '24px' }}>{soul.avatar}</span>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'white' }}>{soul.name}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{soul.description}</div>
            </div>
          </button>
        ))}

        <button style={{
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
        }}>
          <Plus size={16}/>
          Tạo Gia sư mới
        </button>
      </div>
    </motion.div>
  );
}
