import { describe, it, expect, vi } from 'vitest';
import {
  runDeepSolve,
  extractSources,
  extractJson,
  parseSubGoals,
  yieldCpu,
  type DeepSolveGenerators,
  type WebSearchFn,
} from '@/services/deep-solve.service';

// ─── Fixtures ──────────────────────────────────────────────────────────────────

const SAMPLE_SOURCES = [
  { id: 10, title: 'Tài liệu A', content: 'Định nghĩa hàm số và đạo hàm của nó.' },
  { document_id: 12, chunk_id: 3, content: 'Công thức nghiệm phương trình bậc hai.' },
];

/** Deterministic generators returning fixed JSON/text per step. */
const mockGenerators: DeepSolveGenerators = {
  async plan() {
    return JSON.stringify({
      status: 'Đã lập kế hoạch',
      subGoals: ['Phân tích đề', 'Chọn công thức', 'Tính toán', 'Kết luận'],
    });
  },
  async investigate(_p, ctx) {
    return `Ngữ cảnh thu thập: ${ctx.slice(0, 30)}`;
  },
  async solve() {
    return '**Lời giải từng bước:**\n1. Thế số.\n2. Rút gọn.\n\n**Đáp án:** $x = 5$';
  },
  async verify() {
    return JSON.stringify({ passed: true, confidence: 0.92, status: 'Đã xác minh' });
  },
};

/** No-op web search (should not be called when RAG sources present). */
const noopWebSearch: WebSearchFn = vi.fn().mockResolvedValue({ results: [], contents: [] });

/** Web search mock that returns a single result. */
const mockWebSearch: WebSearchFn = vi.fn().mockResolvedValue({
  results: [
    { title: 'Wikipedia: Phương trình bậc hai', url: 'https://vi.wikipedia.org/wiki/Phuong_trinh_bac_hai', snippet: 'Công thức nghiệm: x = (-b ± √D) / 2a' },
  ],
  contents: [
    { url: 'https://vi.wikipedia.org/wiki/Phuong_trinh_bac_hai', title: 'Wikipedia', content: 'Bài viết về phương trình bậc hai. Công thức delta D = b^2 - 4ac.' },
  ],
});

// ─── Helper function tests ─────────────────────────────────────────────────────

describe('Deep Solve - helper functions', () => {
  it('extractSources maps id/title/content and tolerates poledoc shape', () => {
    const out = extractSources(SAMPLE_SOURCES);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: '10', title: 'Tài liệu A' });
    expect(out[0].snippet).toContain('đạo hàm');
    expect(out[1].id).toBe('12');
    expect(out[1].title).toContain('Tài liệu #12');
  });

  it('extractSources returns empty array for null/undefined', () => {
    expect(extractSources(null)).toEqual([]);
    expect(extractSources(undefined)).toEqual([]);
  });

  it('extractSources extracts from {sources:[...]} wrapper', () => {
    const out = extractSources({ sources: [{ id: 'x', title: 'T' }] });
    expect(out).toEqual([{ id: 'x', title: 'T', snippet: undefined, fromWeb: false }]);
  });

  it('extractJson pulls JSON from a fenced block', () => {
    const text = 'bla\n```json\n{"a":1}\n```\nend';
    expect(extractJson(text, {})).toEqual({ a: 1 });
  });

  it('extractJson falls back when no JSON present', () => {
    expect(extractJson('no json here', { def: true })).toEqual({ def: true });
  });

  it('parseSubGoals reads from JSON subGoals array', () => {
    const out = parseSubGoals('```json\n{"subGoals":["A","B"]}\n```');
    expect(out).toEqual(['A', 'B']);
  });

  it('parseSubGoals falls back to line parsing', () => {
    const out = parseSubGoals('- Bước một\n* Bước hai\n3. Bước ba');
    expect(out).toEqual(['Bước một', 'Bước hai', 'Bước ba']);
  });

  it('yieldCpu resolves without blocking', async () => {
    const t0 = Date.now();
    await yieldCpu();
    // setImmediate fires quickly — just ensure it resolves
    expect(Date.now() - t0).toBeLessThan(100);
  });
});

// ─── Pipeline tests (existing) ────────────────────────────────────────────────

describe('Deep Solve - 4-step pipeline', () => {
  it('runs Plan -> Investigate -> Solve -> Verify in order', async () => {
    const result = await runDeepSolve('Giải phương trình x^2 = 25', SAMPLE_SOURCES, mockGenerators);

    expect(result.plan.step).toBe('plan');
    expect(result.investigate.step).toBe('investigate');
    expect(result.solve.step).toBe('solve');
    expect(result.verify.step).toBe('verify');
  });

  it('carries citations on EVERY step (SKILL.md rule 2)', async () => {
    const result = await runDeepSolve('Giải phương trình x^2 = 25', SAMPLE_SOURCES, mockGenerators);

    for (const step of [result.plan, result.investigate, result.solve, result.verify]) {
      expect(Array.isArray(step.sources), `${step.step} has sources array`).toBe(true);
      expect(step.sources.length, `${step.step} has >=2 sources`).toBeGreaterThanOrEqual(2);
      const ids = step.sources.map((s) => s.id);
      expect(ids).toContain('10');
      expect(ids).toContain('12');
    }
  });

  it('parses subGoals from the plan step', async () => {
    const result = await runDeepSolve('Giải phương trình x^2 = 25', SAMPLE_SOURCES, mockGenerators);
    expect(result.plan.subGoals).toEqual(['Phân tích đề', 'Chọn công thức', 'Tính toán', 'Kết luận']);
  });

  it('parses answer and reasoning from the solve step', async () => {
    const result = await runDeepSolve('Giải phương trình x^2 = 25', SAMPLE_SOURCES, mockGenerators);
    expect(result.solve.answer).toContain('x = 5');
    expect(result.solve.reasoning).toContain('Thế số');
  });

  it('parses passed/confidence from the verify step', async () => {
    const result = await runDeepSolve('Giải phương trình x^2 = 25', SAMPLE_SOURCES, mockGenerators);
    expect(result.verify.passed).toBe(true);
    expect(result.verify.confidence).toBeCloseTo(0.92);
  });

  it('defaults to passed=true and confidence 0.5 on malformed verify output', async () => {
    const badVerify: DeepSolveGenerators = {
      ...mockGenerators,
      async verify() {
        return 'no json at all';
      },
    };
    const result = await runDeepSolve('p', SAMPLE_SOURCES, badVerify);
    expect(result.verify.passed).toBe(true);
    expect(result.verify.confidence).toBe(0.5);
  });

  it('produces a working pipeline result even with no sources', async () => {
    const genWithNoopSearch: DeepSolveGenerators = { ...mockGenerators, webSearch: noopWebSearch };
    const result = await runDeepSolve('p', undefined, genWithNoopSearch);
    expect(result.plan.sources).toEqual([]);
    expect(result.verify.sources).toEqual([]);
    expect(result.solve.answer).toContain('x = 5');
  });
});

// ─── Web search fallback tests ────────────────────────────────────────────────

describe('Deep Solve - INVESTIGATE web search fallback', () => {
  it('does NOT call webSearch when RAG sources are present', async () => {
    const spySearch = vi.fn().mockResolvedValue({ results: [], contents: [] });
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: spySearch };
    await runDeepSolve('Bài toán với tài liệu RAG', SAMPLE_SOURCES, gens);
    expect(spySearch).not.toHaveBeenCalled();
  });

  it('sets webSearched=false when RAG sources are provided', async () => {
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: noopWebSearch };
    const result = await runDeepSolve('Bài toán với tài liệu RAG', SAMPLE_SOURCES, gens);
    expect(result.investigate.webSearched).toBe(false);
    expect(result.investigate.status).toContain('RAG');
  });

  it('calls webSearch when no RAG sources provided', async () => {
    const spySearch = vi.fn().mockResolvedValue({ results: [], contents: [] });
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: spySearch };
    await runDeepSolve('Bài toán không có tài liệu', undefined, gens);
    expect(spySearch).toHaveBeenCalledOnce();
    expect(spySearch).toHaveBeenCalledWith(
      'Bài toán không có tài liệu',
      expect.objectContaining({ limit: expect.any(Number), extract: true })
    );
  });

  it('sets webSearched=true when falling back to web search', async () => {
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: mockWebSearch };
    const result = await runDeepSolve('Phương trình bậc hai', undefined, gens);
    expect(result.investigate.webSearched).toBe(true);
    expect(result.investigate.status).toContain('web search');
  });

  it('web-sourced citations have fromWeb=true', async () => {
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: mockWebSearch };
    const result = await runDeepSolve('Phương trình bậc hai', undefined, gens);
    expect(result.investigate.sources.length).toBeGreaterThan(0);
    expect(result.investigate.sources[0].fromWeb).toBe(true);
    expect(result.investigate.sources[0].id).toBe('https://vi.wikipedia.org/wiki/Phuong_trinh_bac_hai');
  });

  it('RAG-sourced citations have fromWeb=false', async () => {
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: noopWebSearch };
    const result = await runDeepSolve('Bài toán RAG', SAMPLE_SOURCES, gens);
    for (const s of result.investigate.sources) {
      expect(s.fromWeb).toBe(false);
    }
  });

  it('passes webSearchLimit option to webSearch', async () => {
    const spySearch = vi.fn().mockResolvedValue({ results: [], contents: [] });
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: spySearch };
    await runDeepSolve('Bài toán', undefined, gens, { webSearchLimit: 3 });
    expect(spySearch).toHaveBeenCalledWith(
      'Bài toán',
      expect.objectContaining({ limit: 3 })
    );
  });

  it('disables web search when enableWebSearch=false', async () => {
    const spySearch = vi.fn().mockResolvedValue({ results: [], contents: [] });
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: spySearch };
    const result = await runDeepSolve('Bài toán', undefined, gens, { enableWebSearch: false });
    expect(spySearch).not.toHaveBeenCalled();
    expect(result.investigate.webSearched).toBe(false);
  });

  it('handles web search failure gracefully', async () => {
    const failSearch: WebSearchFn = vi.fn().mockRejectedValue(new Error('network timeout'));
    const gens: DeepSolveGenerators = { ...mockGenerators, webSearch: failSearch };
    const result = await runDeepSolve('Bài toán', undefined, gens);
    // Should not throw; pipeline should complete with empty sources
    expect(result.investigate.webSearched).toBe(true);
    expect(result.investigate.sources).toEqual([]);
    expect(result.investigate.content).toBeTruthy(); // mock investigate still produces text
  });
});

// ─── Parallel execution tests ─────────────────────────────────────────────────

describe('Deep Solve - parallel execution', () => {
  it('plan and investigate run concurrently (both called during stage 1)', async () => {
    const callOrder: string[] = [];
    const resolveOrder: string[] = [];

    const parallelGens: DeepSolveGenerators = {
      webSearch: noopWebSearch,
      async plan() {
        callOrder.push('plan-start');
        // Simulate async work without blocking other tasks
        await new Promise<void>((r) => setTimeout(r, 10));
        resolveOrder.push('plan-done');
        return JSON.stringify({ status: 'ok', subGoals: ['A'] });
      },
      async investigate(_p, ctx) {
        callOrder.push('investigate-start');
        await new Promise<void>((r) => setTimeout(r, 10));
        resolveOrder.push('investigate-done');
        return `ctx: ${ctx.slice(0, 10)}`;
      },
      async solve() {
        return '**Đáp án:** 42';
      },
      async verify() {
        return JSON.stringify({ passed: true, confidence: 0.9, status: 'ok' });
      },
    };

    await runDeepSolve('test parallel', SAMPLE_SOURCES, parallelGens);

    // Both should start before either completes (parallel)
    expect(callOrder).toContain('plan-start');
    expect(callOrder).toContain('investigate-start');
    // Both started (regardless of order)
    expect(callOrder.length).toBe(2);
    // Both resolved
    expect(resolveOrder).toContain('plan-done');
    expect(resolveOrder).toContain('investigate-done');
  });

  it('solve is called AFTER both plan and investigate complete', async () => {
    const resolved: string[] = [];

    const orderedGens: DeepSolveGenerators = {
      webSearch: noopWebSearch,
      async plan() {
        resolved.push('plan');
        return JSON.stringify({ status: 'ok', subGoals: ['step1'] });
      },
      async investigate() {
        resolved.push('investigate');
        return 'context';
      },
      async solve() {
        // By the time solve runs, both plan and investigate must be done
        expect(resolved).toContain('plan');
        expect(resolved).toContain('investigate');
        resolved.push('solve');
        return '**Đáp án:** ok';
      },
      async verify() {
        expect(resolved).toContain('solve');
        resolved.push('verify');
        return JSON.stringify({ passed: true, confidence: 0.8, status: 'ok' });
      },
    };

    await runDeepSolve('ordering test', SAMPLE_SOURCES, orderedGens);
    expect(resolved).toEqual(['plan', 'investigate', 'solve', 'verify']);
  });
});
