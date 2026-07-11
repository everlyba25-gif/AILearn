import { describe, it, expect } from 'vitest';
import {
  IdeationAgent,
  buildIdeationPrompt,
  parseProposal,
  type LlmGenerate,
} from './ideation.agent';

const SAMPLE_RAW = JSON.stringify({
  title: 'Lập trình Python',
  description: 'Sách từ số 0',
  knowledge_bases: ['kb1'],
  language: 'vi',
  chapters: [
    {
      title: 'Chương 1: Cơ bản',
      learning_objectives: ['Hiểu biến'],
      summary: 'Tổng quan',
      content_type: 'text',
      pages: [{ title: 'Biến và kiểu', content_type: 'text' }],
    },
  ],
  concept_nodes: [{ id: 'n1', label: 'Biến' }],
  concept_edges: [{ from: 'n1', to: 'n2', label: 'dẫn đến' }],
});

describe('IdeationAgent (Task 2)', () => {
  it('propose() returns a BookProposal from a stubbed LLM', async () => {
    const llm: LlmGenerate = async () => SAMPLE_RAW;
    const agent = new IdeationAgent(llm);
    const proposal = await agent.propose({ intent: 'Học Python' });
    expect(proposal.title).toBe('Lập trình Python');
    expect(proposal.chapters).toHaveLength(1);
    expect(proposal.chapters[0].pages[0].title).toBe('Biến và kiểu');
    expect(proposal.concept_nodes[0].label).toBe('Biến');
    expect(proposal.concept_edges[0].from).toBe('n1');
  });

  it('parseProposal() tolerates code fences', () => {
    const wrapped = '```json\n' + SAMPLE_RAW + '\n```';
    const p = parseProposal(wrapped);
    expect(p.title).toBe('Lập trình Python');
  });

  it('parseProposal() throws on missing chapters', () => {
    expect(() => parseProposal(JSON.stringify({ title: 'X' }))).toThrow();
  });

  it('parseProposal() throws when no JSON is present', () => {
    expect(() => parseProposal('xin chào, không có json')).toThrow();
  });

  it('buildIdeationPrompt() includes intent, KBs and context', () => {
    const prompt = buildIdeationPrompt({
      intent: 'Toán cao cấp',
      knowledge_bases: ['kb-a'],
      kbContext: 'tài liệu về đạo hàm',
    });
    expect(prompt).toContain('Toán cao cấp');
    expect(prompt).toContain('kb-a');
    expect(prompt).toContain('tài liệu về đạo hàm');
  });
});
