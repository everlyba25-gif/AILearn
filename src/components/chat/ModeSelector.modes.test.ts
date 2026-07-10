import { describe, it, expect } from 'vitest';
import { resolveModes, type ResolvedMode } from './ModeSelector';
import type { BaseCapability } from '../../services/capability-registry.service';

const ALL_SIX_IDS = ['chat', 'solve', 'quiz', 'research', 'animator', 'deep-solve'];

/** Build a minimal capability to feed into resolveModes without a DOM/server. */
function makeCapability(id: string, name: string, description: string): BaseCapability {
  return {
    id,
    name,
    description,
    stages: [],
    systemPrompt: '',
    run: async () => {},
  };
}

describe('resolveModes', () => {
  it('returns all 6 mode ids even when the registry is empty', () => {
    const modes: ResolvedMode[] = resolveModes([]);
    expect(modes).toHaveLength(6);
    expect(modes.map((m) => m.id)).toEqual(ALL_SIX_IDS);
    // no enrichment when no capability is registered
    expect(modes.every((m) => m.name === undefined && m.description === undefined)).toBe(true);
  });

  it('keeps all 6 modes when the global singleton is empty (runtime fallback)', () => {
    // default arg reads capabilityRegistry.list() which is empty in production
    const modes = resolveModes();
    expect(modes).toHaveLength(6);
    expect(modes.map((m) => m.id)).toEqual(ALL_SIX_IDS);
  });

  it('merges name/description for chat and deep_solve when registered', () => {
    const caps = [
      makeCapability('chat', 'Chat Capability', 'Conversational tutoring.'),
      makeCapability('deep_solve', 'Deep Solve Capability', 'Multi-step problem solving.'),
    ];
    const modes = resolveModes(caps);
    expect(modes).toHaveLength(6);

    const chat = modes.find((m) => m.id === 'chat')!;
    expect(chat.name).toBe('Chat Capability');
    expect(chat.description).toBe('Conversational tutoring.');

    const deepSolve = modes.find((m) => m.id === 'deep-solve')!;
    expect(deepSolve.name).toBe('Deep Solve Capability');
    expect(deepSolve.description).toBe('Multi-step problem solving.');

    // modes without a capability keep no enrichment
    const solve = modes.find((m) => m.id === 'solve')!;
    expect(solve.name).toBeUndefined();
    expect(solve.description).toBeUndefined();
  });
});
