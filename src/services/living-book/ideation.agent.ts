/**
 * Living Book — Stage 1: Ideation Agent (Task 2)
 *
 * Given a user intent + knowledge-base context, propose a BookProposal
 * (outline of chapters, per-chapter pages, and a concept graph).
 *
 * The LLM boundary is injected (`LlmGenerate`) so the agent is fully testable
 * without a real API key. When no key is configured the injected stub returns a
 * deterministic JSON proposal — mirroring the chat route's dev-mode behavior.
 */

import { ai } from '@/lib/ai/ai-adapter';
import type { BookProposal, ConceptEdge, ConceptNode } from './book.models';

/** Minimal LLM boundary used by the agent (keeps it testable). */
export type LlmGenerate = (prompt: string, systemPrompt: string) => Promise<string>;

export interface IdeationInput {
  intent: string;
  knowledge_bases?: string[];
  language?: string;
  kbContext?: string;
}

const IDEATION_SYSTEM_PROMPT = `Bạn là IdeationAgent của AILearn — chuyên gia thiết kế chương trình học.
Dựa trên ý định của người học và bối cảnh tài liệu, hãy đề xuất một đề cương sách tương tác.
PHẢI trả về DUY NHẤT một object JSON hợp lệ (không markdown, không giải thích) theo schema:
{
  "title": string,
  "description": string,
  "knowledge_bases": string[],
  "language": string,
  "chapters": [{ "title": string, "learning_objectives": string[], "summary": string, "content_type": string, "pages": [{ "title": string, "content_type": string }] }],
  "concept_nodes": [{ "id": string, "label": string }],
  "concept_edges": [{ "from": string, "to": string, "label": string }]
}
concept_nodes/concept_edges mô tả đồ thị khái niệm (Mermaid) giữa các chương.`;

/** Extract the first JSON object from a model response (tolerant of code fences). */
export function parseProposal(raw: string): BookProposal {
  const cleaned = raw
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('IdeationAgent: no JSON object found in response');
  }
  const obj = JSON.parse(cleaned.slice(start, end + 1)) as Partial<BookProposal>;
  if (!obj.title || !Array.isArray(obj.chapters)) {
    throw new Error('IdeationAgent: proposal missing title or chapters');
  }
  return {
    title: obj.title,
    description: obj.description ?? '',
    knowledge_bases: obj.knowledge_bases ?? [],
    language: obj.language ?? 'vi',
    chapters: obj.chapters,
    concept_nodes: (obj.concept_nodes ?? []) as ConceptNode[],
    concept_edges: (obj.concept_edges ?? []) as ConceptEdge[],
  };
}

/** Build the user prompt for the LLM from the ideation input. */
export function buildIdeationPrompt(input: IdeationInput): string {
  const kb = input.knowledge_bases?.length
    ? `\nKho tri thức liên quan: ${input.knowledge_bases.join(', ')}`
    : '';
  const ctx = input.kbContext ? `\n\nBối cảnh tài liệu:\n${input.kbContext}` : '';
  return `Ý định của người học: ${input.intent}${kb}${ctx}\n\nHãy đề xuất đề cương sách.`;
}

export class IdeationAgent {
  constructor(private readonly llm: LlmGenerate = (p, s) => ai.generate(p, s)) {}

  async propose(input: IdeationInput): Promise<BookProposal> {
    const raw = await this.llm(buildIdeationPrompt(input), IDEATION_SYSTEM_PROMPT);
    return parseProposal(raw);
  }
}

export const ideationAgent = new IdeationAgent();
