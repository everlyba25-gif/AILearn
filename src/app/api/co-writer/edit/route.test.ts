import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReadableStream } from 'stream/web';

// Mock the heavy external dependencies before importing the route.
const mockQuery = vi.fn();
const mockWebSearch = vi.fn();
const mockGenerateStream = vi.fn();
const mockRecordOperation = vi.fn();

vi.mock('@/services/poledoc.service', () => ({
  poledocService: { query: (...args: any[]) => mockQuery(...args) },
}));
vi.mock('@/services/web-search.service', () => ({
  runWebSearch: (...args: any[]) => mockWebSearch(...args),
}));
vi.mock('@/lib/ai/ai-adapter', () => ({
  ai: { generateStream: (...args: any[]) => mockGenerateStream(...args) },
}));
vi.mock('@/services/co-writer-storage.service', () => ({
  coWriterStorage: { recordOperation: (...args: any[]) => mockRecordOperation(...args) },
}));

const { buildEditSystemPrompt, stripMarkdownFence, POST } = await import('./route');
const { NextRequest } = await import('next/server');

/** Build a ReadableStream<string> from chunks, like ai.generateStream returns. */
function strStream(chunks: string[]): ReadableStream<string> {
  return new ReadableStream<string>({
    start(controller) {
      for (const c of chunks) controller.enqueue(c);
      controller.close();
    },
  });
}

/** Read all SSE `data:` payloads from the response body. */
async function readSSE(res: Response): Promise<any[]> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  const out: any[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const events = buf.split('\n\n');
    buf = events.pop() ?? '';
    for (const ev of events) {
      const line = ev.replace(/^data: /, '').trim();
      if (line) out.push(JSON.parse(line));
    }
  }
  return out;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGenerateStream.mockResolvedValue(strStream(['The edited passage.']));
  mockRecordOperation.mockResolvedValue(undefined);
});

describe('buildEditSystemPrompt (EditAgent Task 2)', () => {
  it('includes rewrite guidance for the rewrite action', () => {
    const p = buildEditSystemPrompt({ text: 'Some passage.', action: 'rewrite' });
    expect(p).toContain('improve clarity');
    expect(p).toContain('OUTPUT RULE');
    expect(p).toContain('ONLY the edited passage');
  });

  it('includes shorten guidance and keeps facts', () => {
    const p = buildEditSystemPrompt({ text: 'x', action: 'shorten' });
    expect(p).toContain('Condense');
    expect(p).toContain('strictly shorter');
  });

  it('includes expand guidance and stays longer', () => {
    const p = buildEditSystemPrompt({ text: 'x', action: 'expand' });
    expect(p).toContain('Expand the passage');
    expect(p).toContain('strictly longer');
  });

  it('injects the user instruction when provided', () => {
    const p = buildEditSystemPrompt({ text: 'x', action: 'rewrite', instruction: 'Make it friendlier' });
    expect(p).toContain('User instruction: Make it friendlier');
  });

  it('adds a RAG grounding note for source=rag', () => {
    const p = buildEditSystemPrompt({ text: 'x', action: 'rewrite', source: 'rag' });
    expect(p).toContain('knowledge-base context');
  });

  it('adds a web enrichment note for source=web', () => {
    const p = buildEditSystemPrompt({ text: 'x', action: 'rewrite', source: 'web' });
    expect(p).toContain('web knowledge');
  });

  it('omits source notes when source is absent', () => {
    const p = buildEditSystemPrompt({ text: 'x', action: 'rewrite' });
    expect(p).not.toContain('knowledge-base context');
    expect(p).not.toContain('web knowledge');
  });

  it('forbids code fences and commentary in the output', () => {
    const p = buildEditSystemPrompt({ text: 'x', action: 'rewrite' });
    expect(p).toContain('Do NOT wrap it in code fences');
  });
});

describe('stripMarkdownFence (#5)', () => {
  it('strips a single surrounding ```markdown fence', () => {
    const input = '```markdown\nSome **bold** text.\n```';
    expect(stripMarkdownFence(input)).toBe('Some **bold** text.');
  });

  it('strips a bare ``` fence', () => {
    const input = '```\nplain text\n```';
    expect(stripMarkdownFence(input)).toBe('plain text');
  });

  it('strips leading/trailing whitespace', () => {
    const input = '```\n  spaced  \n```';
    expect(stripMarkdownFence(input)).toBe('spaced');
  });

  it('leaves fenceless text untouched', () => {
    expect(stripMarkdownFence('just a paragraph')).toBe('just a paragraph');
  });

  it('leaves an open (non-closing) fence untouched', () => {
    const input = '```markdown\nonly opening fence';
    expect(stripMarkdownFence(input)).toBe(input.trim());
  });
});

describe('POST /api/co-writer/edit', () => {
  it('400 when text is missing', async () => {
    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ action: 'rewrite' }) }));
    expect(res.status).toBe(400);
  });

  it('400 when action is invalid', async () => {
    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ text: 'hi', action: 'explode' }) }));
    expect(res.status).toBe(400);
  });

  it('streams the cleaned edit without a fence for a plain rewrite', async () => {
    mockGenerateStream.mockResolvedValue(strStream(['```markdown\nPolished text.\n```']));
    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ text: 'rough text', action: 'rewrite' }) }));
    const events = await readSSE(res);
    const edited = events.find((e) => typeof e.edited_text === 'string')!.edited_text;
    expect(edited).toBe('Polished text.');
    expect(events.some((e) => e.operation_id)).toBe(true);
    // No grounding context should be passed when source is absent.
    expect(mockQuery).not.toHaveBeenCalled();
    expect(mockWebSearch).not.toHaveBeenCalled();
  });

  it('#1 injects RAG context when source=rag with projectId', async () => {
    mockQuery.mockResolvedValue({ sources: [{ document_id: 1, chunk_id: 1, content: 'RAG fact A.' }, { document_id: 1, chunk_id: 2, content: 'RAG fact B.' }] });
    mockGenerateStream.mockResolvedValue(strStream(['Grounded rewrite.']));

    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ text: 'orig', action: 'rewrite', source: 'rag', projectId: 42, instruction: 'improve' }) }));
    await readSSE(res);

    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery).toHaveBeenCalledWith(42, 'improve', undefined);
    // The RAG content must reach the LLM as "Reference Context".
    const llmArg = mockGenerateStream.mock.calls[0][0][0].content;
    expect(llmArg).toContain('Reference Context (Knowledge Base)');
    expect(llmArg).toContain('RAG fact A.');
    expect(llmArg).toContain('RAG fact B.');
  });

  it('#1 injects web context when source=web', async () => {
    mockWebSearch.mockResolvedValue({ results: [{ title: 'Src', url: 'https://e.com', snippet: 'snip' }], contents: [{ url: 'https://e.com', title: 'Src', content: 'web body' }] });
    mockGenerateStream.mockResolvedValue(strStream(['Web-enriched.']));

    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ text: 'orig', action: 'expand', source: 'web', instruction: 'add detail' }) }));
    await readSSE(res);

    expect(mockWebSearch).toHaveBeenCalledTimes(1);
    expect(mockWebSearch).toHaveBeenCalledWith('add detail', { limit: 5, extract: true });
    const llmArg = mockGenerateStream.mock.calls[0][0][0].content;
    expect(llmArg).toContain('Reference Context (Web)');
    expect(llmArg).toContain('web body');
  });

  it('#1 is fail-soft: RAG error proceeds without context', async () => {
    mockQuery.mockRejectedValue(new Error('poledoc down'));
    mockGenerateStream.mockResolvedValue(strStream(['Still edited.']));

    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ text: 'orig', action: 'rewrite', source: 'rag', projectId: 7 }) }));
    const events = await readSSE(res);
    const edited = events.find((e) => typeof e.edited_text === 'string')!.edited_text;
    expect(edited).toBe('Still edited.');
    // No Reference Context leaked into the prompt when retrieval failed.
    const llmArg = mockGenerateStream.mock.calls[0][0][0].content;
    expect(llmArg).not.toContain('Reference Context');
  });

  it('#1 skips RAG fetch when projectId is absent', async () => {
    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ text: 'orig', action: 'rewrite', source: 'rag' }) }));
    await readSSE(res);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('#4 records the operation (with instruction + docId) after a plain edit', async () => {
    mockGenerateStream.mockResolvedValue(strStream(['Final text.']));
    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ text: 'orig', action: 'expand', instruction: 'add examples', docId: 'doc9' }) }));
    const events = await readSSE(res);
    expect(events.some((e) => e.operation_id)).toBe(true);

    expect(mockRecordOperation).toHaveBeenCalledTimes(1);
    const op = mockRecordOperation.mock.calls[0][0];
    expect(op.original).toBe('orig');
    expect(op.edited).toBe('Final text.');
    expect(op.action).toBe('expand');
    expect(op.instruction).toBe('add examples');
    expect(op.doc_id).toBe('doc9');
  });

  it('#4 records a doc_id of null when none is provided', async () => {
    mockGenerateStream.mockResolvedValue(strStream(['x']));
    const res = await POST(new NextRequest('http://x/api/co-writer/edit', { method: 'POST', body: JSON.stringify({ text: 'orig', action: 'rewrite' }) }));
    await readSSE(res);
    const op = mockRecordOperation.mock.calls[0][0];
    expect(op.doc_id).toBeNull();
  });
});
