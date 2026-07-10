import { describe, it, expect } from 'vitest';
import { buildEditSystemPrompt, type EditRequest } from './route';

/** Helper to build a minimal request. */
function req(over: Partial<EditRequest> = {}): EditRequest {
  return { text: 'Some passage.', action: 'rewrite', ...over };
}

describe('buildEditSystemPrompt (EditAgent Task 2)', () => {
  it('includes rewrite guidance for the rewrite action', () => {
    const p = buildEditSystemPrompt(req({ action: 'rewrite' }));
    expect(p).toContain('improve clarity');
    expect(p).toContain('OUTPUT RULE');
    expect(p).toContain('ONLY the edited passage');
  });

  it('includes shorten guidance and keeps facts', () => {
    const p = buildEditSystemPrompt(req({ action: 'shorten' }));
    expect(p).toContain('Condense');
    expect(p).toContain('strictly shorter');
  });

  it('includes expand guidance and stays longer', () => {
    const p = buildEditSystemPrompt(req({ action: 'expand' }));
    expect(p).toContain('Expand the passage');
    expect(p).toContain('strictly longer');
  });

  it('injects the user instruction when provided', () => {
    const p = buildEditSystemPrompt(req({ action: 'rewrite', instruction: 'Make it friendlier' }));
    expect(p).toContain('User instruction: Make it friendlier');
  });

  it('adds a RAG grounding note for source=rag', () => {
    const p = buildEditSystemPrompt(req({ source: 'rag' }));
    expect(p).toContain('knowledge-base context');
  });

  it('adds a web enrichment note for source=web', () => {
    const p = buildEditSystemPrompt(req({ source: 'web' }));
    expect(p).toContain('web knowledge');
  });

  it('omits source notes when source is absent', () => {
    const p = buildEditSystemPrompt(req());
    expect(p).not.toContain('knowledge-base context');
    expect(p).not.toContain('web knowledge');
  });

  it('forbids code fences and commentary in the output', () => {
    const p = buildEditSystemPrompt(req());
    expect(p).toContain('Do NOT wrap it in code fences');
  });
});
