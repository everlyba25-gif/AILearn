import { describe, it, expect } from 'vitest';
import {
  createUnifiedContext,
  updateUnifiedContext,
  type UnifiedContext,
  type Message,
} from '@/lib/unified-context';
import type { CapabilityContext } from '@/services/capability-registry.service';

describe('createUnifiedContext', () => {
  it('applies sensible defaults', () => {
    const ctx = createUnifiedContext();
    expect(ctx.messages).toEqual([]);
    expect(ctx.enabledTools).toEqual([]);
    expect(ctx.knowledgeBases).toEqual([]);
    expect(ctx.activeCapability).toBe('chat');
    expect(ctx.language).toBe('vi');
    expect(ctx.configOverrides).toEqual({});
    expect(ctx.metadata).toEqual({});
    expect(typeof ctx.sessionId).toBe('string');
    expect(ctx.sessionId.length).toBeGreaterThan(0);
  });

  it('overrides defaults with provided partial fields', () => {
    const ctx = createUnifiedContext({
      sessionId: 's1',
      language: 'en',
      enabledTools: ['rag', 'web_search'],
      messages: [{ id: 1, role: 'user', content: 'hi' }],
    });
    expect(ctx.sessionId).toBe('s1');
    expect(ctx.language).toBe('en');
    expect(ctx.enabledTools).toEqual(['rag', 'web_search']);
    expect(ctx.messages[0].content).toBe('hi');
  });

  it('generates a fresh sessionId when not provided', () => {
    expect(createUnifiedContext().sessionId).not.toBe(createUnifiedContext().sessionId);
  });
});

describe('updateUnifiedContext', () => {
  it('merges immutably without mutating the input', () => {
    const original = createUnifiedContext({ sessionId: 's' });
    const updated = updateUnifiedContext(original, { language: 'en' });
    expect(original.language).toBe('vi');
    expect(updated.language).toBe('en');
    expect(updated).not.toBe(original);
  });
});

describe('CapabilityContext compatibility', () => {
  it('is assignable to CapabilityContext (Task 2)', () => {
    const ctx: UnifiedContext = createUnifiedContext({ sessionId: 's' });
    const asCapability: CapabilityContext = ctx;
    expect(asCapability.sessionId).toBe('s');
    expect(Array.isArray(asCapability.messages)).toBe(true);
  });

  it('messages use the canonical Message shape', () => {
    const msg: Message = { id: 1, role: 'assistant', content: 'x', thinking: 't', source: 'src' };
    expect(msg.role).toBe('assistant');
  });
});
