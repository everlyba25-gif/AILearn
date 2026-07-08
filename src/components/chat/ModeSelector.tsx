'use client';

import React from 'react';
import { MessageSquare, Zap, BookOpen, Search, Variable, Menu, Plus } from 'lucide-react';

interface ModeSelectorProps {
  currentMode: string;
  setMode: (mode: string) => void;
  onHistoryClick?: () => void;
  onNewSessionClick?: () => void;
}

export default function ModeSelector({
  currentMode,
  setMode,
  onHistoryClick,
  onNewSessionClick,
}: ModeSelectorProps) {
  const modes = [
    { id: 'chat', icon: <MessageSquare size={18}/>, label: 'Chat' },
    { id: 'solve', icon: <Zap size={18}/>, label: 'Solve' },
    { id: 'quiz', icon: <BookOpen size={18}/>, label: 'Quiz' },
    { id: 'research', icon: <Search size={18}/>, label: 'Research' },
    { id: 'animator', icon: <Variable size={18}/>, label: 'Animator' },
  ];

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      margin: '0 16px 16px',
      gap: '8px'
    }}>
      {/* Red Box Location - History Hamburger */}
      {onHistoryClick && (
        <button
          onClick={onHistoryClick}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'var(--bg-glass)',
            border: '1px solid var(--border-glass)',
            color: 'var(--text-dim)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-glass)'; }}
        >
          <Menu size={20} />
        </button>
      )}

      {/* Mode tabs selector */}
      <div className="glass" style={{
        display: 'flex',
        gap: '4px',
        padding: '6px',
        borderRadius: '16px',
        flex: 1,
        justifyContent: 'center',
        overflowX: 'auto',
        scrollbarWidth: 'none'
      }}>
        {modes.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '10px',
              border: 'none',
              background: currentMode === m.id ? 'var(--accent)' : 'transparent',
              color: currentMode === m.id ? 'white' : 'var(--text-dim)',
              whiteSpace: 'nowrap',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'background 0.2s, color 0.2s'
            }}
          >
            {m.icon}
            {m.label}
          </button>
        ))}
      </div>

      {/* Blue Box Location - New Session Plus */}
      {onNewSessionClick && (
        <button
          onClick={onNewSessionClick}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'var(--bg-glass)',
            border: '1px solid var(--border-glass)',
            color: 'var(--text-dim)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-glass)'; }}
        >
          <Plus size={20} />
        </button>
      )}
    </div>
  );
}
