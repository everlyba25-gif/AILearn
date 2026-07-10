'use client';

import React from 'react';
import { MessageSquare, Zap, BookOpen, Search, Variable, Layers, Menu, Plus } from 'lucide-react';
import { capabilityRegistry, type BaseCapability } from '../../services/capability-registry.service';

interface ModeSelectorProps {
  currentMode: string;
  setMode: (mode: string) => void;
  onHistoryClick?: () => void;
  onNewSessionClick?: () => void;
}

/**
 * Safe source of truth for the 6 mode ids, icons and labels. The UI must ALWAYS
 * render all six modes even when the capability registry is empty at runtime
 * (capabilities self-register and nothing registers them in production yet).
 */
const BASE_MODES: { id: string; icon: React.ReactNode; label: string }[] = [
  { id: 'chat', icon: <MessageSquare size={18} />, label: 'Chat' },
  { id: 'solve', icon: <Zap size={18} />, label: 'Solve' },
  { id: 'quiz', icon: <BookOpen size={18} />, label: 'Quiz' },
  { id: 'research', icon: <Search size={18} />, label: 'Research' },
  { id: 'animator', icon: <Variable size={18} />, label: 'Animator' },
  { id: 'deep-solve', icon: <Layers size={18} />, label: 'Deep Solve' },
];

/** Maps a UI mode id to its capability id in the registry. */
const MODE_TO_CAPABILITY: Record<string, string> = {
  'deep-solve': 'deep_solve',
  chat: 'chat',
};

/** A mode enriched with its Level-0 progressive-disclosure metadata (if any). */
export interface ResolvedMode {
  id: string;
  icon: React.ReactNode;
  label: string;
  name?: string;
  description?: string;
}

/**
 * Pure helper: start from the 6 hardcoded modes and enrich each with the matching
 * capability's name/description (Level-0 progressive disclosure) when one is
 * registered. NEVER drops a mode — the fallback keeps all six rendering.
 * Pass `capabilities` explicitly to test without touching the global singleton.
 */
export function resolveModes(
  capabilities: BaseCapability[] = capabilityRegistry.list(),
): ResolvedMode[] {
  const byCapabilityId = new Map(capabilities.map((c) => [c.id, c]));
  return BASE_MODES.map((m) => {
    const cap = byCapabilityId.get(MODE_TO_CAPABILITY[m.id] ?? m.id);
    return cap ? { ...m, name: cap.name, description: cap.description } : { ...m };
  });
}

export default function ModeSelector({
  currentMode,
  setMode,
  onHistoryClick,
  onNewSessionClick,
}: ModeSelectorProps) {
  const modes = resolveModes();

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
