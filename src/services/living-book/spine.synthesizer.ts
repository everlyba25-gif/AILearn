/**
 * Living Book — Stage 3: Spine Synthesizer (Task 3)
 *
 * Turns a BookProposal into a Spine: an ordered chapter tree (each chapter owns
 * its page ids) plus a Mermaid concept graph. Deterministic and pure — no LLM
 * dependency, so it is cheap to test and safe to run on every proposal.
 */

import { randomUUID } from 'crypto';
import type { BookProposal, Spine, Chapter, ConceptGraph } from './book.models';

/** Render a concept graph as a Mermaid `graph TD` definition. */
export function conceptGraphToMermaid(graph: ConceptGraph): string {
  const lines: string[] = ['graph TD'];
  for (const n of graph.nodes) {
    lines.push(`  ${n.id}["${n.label.replace(/"/g, "'")}"]`);
  }
  for (const e of graph.edges) {
    const label = e.label ? `|${e.label.replace(/"/g, "'")}|` : '';
    lines.push(`  ${e.from} -->${label} ${e.to}`);
  }
  return lines.join('\n');
}

/** Synthesize a Spine (chapters + their page ids + concept graph) from a proposal. */
export function synthesizeSpine(proposal: BookProposal): Spine {
  const chapters: Chapter[] = proposal.chapters.map((c, i) => {
    const pageIds = (c.pages ?? []).map(() => randomUUID().replace(/-/g, '').slice(0, 12));
    return {
      id: randomUUID().replace(/-/g, '').slice(0, 12),
      title: c.title,
      learning_objectives: c.learning_objectives ?? [],
      summary: c.summary ?? '',
      content_type: c.content_type ?? 'text',
      order: i,
      page_ids: pageIds,
    };
  });

  const concept_graph: ConceptGraph = {
    nodes: proposal.concept_nodes ?? [],
    edges: proposal.concept_edges ?? [],
  };

  return { chapters, concept_graph };
}

export { randomUUID };
