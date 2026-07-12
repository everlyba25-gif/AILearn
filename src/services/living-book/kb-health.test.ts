import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockQuery = vi.fn();
vi.mock('../../lib/db', () => ({
  default: {
    query: (...args: any[]) => mockQuery(...args),
  },
}));

import { checkBookKbCoverage } from './kb-health.service';
import type { Book } from './book.models';

const sampleBook: Book = {
  id: 'b1',
  title: 'Python Programming',
  description: 'Python guide',
  status: 'ready',
  chapter_count: 2,
  page_count: 2,
  knowledge_bases: ['101'],
  language: 'vi',
  created_at: '',
  updated_at: '',
  pages: [],
  spine: {
    chapters: [
      {
        id: 'ch1',
        title: 'Variables and Loops',
        learning_objectives: ['Learn variable declaration', 'Use for loops'],
        summary: 'Basics of python coding',
        content_type: 'theory',
        order: 0,
        page_ids: ['p1'],
      },
      {
        id: 'ch2',
        title: 'Advanced Functions',
        learning_objectives: ['Understand recursion', 'Explain closure functions'],
        summary: 'Higher order functions',
        content_type: 'theory',
        order: 1,
        page_ids: ['p2'],
      },
    ],
    concept_graph: { nodes: [], edges: [] },
  },
};

describe('checkBookKbCoverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 0% coverage when knowledge bases are empty', async () => {
    const bookWithoutKb = { ...sampleBook, knowledge_bases: [] };
    const res = await checkBookKbCoverage(bookWithoutKb);
    expect(res.length).toBe(2);
    expect(res[0].coverageScore).toBe(0);
    expect(res[0].lowCoverage).toBe(true);
  });

  it('calculates coverage correctly based on keyword matches', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          content: 'Python variables and loops are essential. Learn variable declaration.',
        },
      ],
    });

    const res = await checkBookKbCoverage(sampleBook);
    expect(res.length).toBe(2);
    expect(res[0].coverageScore).toBeGreaterThan(50);
    expect(res[0].lowCoverage).toBe(false);

    expect(res[1].coverageScore).toBeLessThan(40);
    expect(res[1].lowCoverage).toBe(true);
    expect(res[1].missingKeywords).toContain('recursion');
  });

  it('handles DB query failure gracefully (fail-soft)', async () => {
    mockQuery.mockRejectedValueOnce(new Error('Fatal DB Error'));
    const res = await checkBookKbCoverage(sampleBook);
    expect(res[0].coverageScore).toBe(0);
    expect(res[0].lowCoverage).toBe(true);
  });
});
