import { describe, it, expect } from 'vitest';
import { synthesizeSpine, conceptGraphToMermaid } from './spine.synthesizer';
import type { BookProposal } from './book.models';

const PROPOSAL: BookProposal = {
  title: 'Sách',
  description: '',
  knowledge_bases: [],
  language: 'vi',
  chapters: [
    {
      title: 'Chương 1',
      learning_objectives: ['A'],
      summary: 'tóm tắt',
      content_type: 'text',
      pages: [{ title: 'Trang 1', content_type: 'text' }, { title: 'Trang 2', content_type: 'text' }],
    },
    {
      title: 'Chương 2',
      learning_objectives: [],
      summary: '',
      content_type: 'text',
      pages: [{ title: 'Trang 3', content_type: 'text' }],
    },
  ],
  concept_nodes: [
    { id: 'n1', label: 'Biến' },
    { id: 'n2', label: 'Hàm' },
  ],
  concept_edges: [{ from: 'n1', to: 'n2', label: 'dẫn đến' }],
};

describe('SpineSynthesizer (Task 3)', () => {
  it('synthesizeSpine() builds an ordered chapter tree with page ids', () => {
    const spine = synthesizeSpine(PROPOSAL);
    expect(spine.chapters).toHaveLength(2);
    expect(spine.chapters[0].order).toBe(0);
    expect(spine.chapters[1].order).toBe(1);
    expect(spine.chapters[0].page_ids).toHaveLength(2);
    expect(spine.chapters[1].page_ids).toHaveLength(1);
    // page ids are unique and non-empty
    const allIds = spine.chapters.flatMap((c) => c.page_ids);
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(spine.chapters[0].learning_objectives).toEqual(['A']);
  });

  it('conceptGraphToMermaid() renders a graph TD definition', () => {
    const spine = synthesizeSpine(PROPOSAL);
    const mermaid = conceptGraphToMermaid(spine.concept_graph);
    expect(mermaid.startsWith('graph TD')).toBe(true);
    expect(mermaid).toContain('n1["Biến"]');
    expect(mermaid).toContain('n1 -->|dẫn đến| n2');
  });

  it('conceptGraphToMermaid() escapes double quotes in labels', () => {
    const mermaid = conceptGraphToMermaid({
      nodes: [{ id: 'x', label: 'a "b" c' }],
      edges: [],
    });
    expect(mermaid).toContain("x[\"a 'b' c\"]");
  });
});
