/**
 * Living Book — Block Generators (Task 4, part A)
 *
 * Pure functions that turn a chapter section / page spec into the initial set of
 * blocks for a page. The compiler then (optionally) enriches TEXT blocks via the
 * LLM. Keeping generators pure makes the compiler deterministic and testable.
 */

import type { BookBlock, BlockType } from './book.models';

let counter = 0;
function blockId(type: BlockType): string {
  counter += 1;
  return `${type.toLowerCase()}_${Date.now().toString(36)}_${counter}`;
}

/** A section of a page, as derived from a chapter/pages proposal. */
export interface PageSpec {
  title: string;
  summary?: string;
  learning_objectives?: string[];
  content_type?: string;
}

/** Build the initial block list for a page from its spec. */
export function generateBlocksForPage(spec: PageSpec): BookBlock[] {
  const blocks: BookBlock[] = [];

  blocks.push(makeBlock('SECTION', { title: spec.title }));

  if (spec.summary) {
    blocks.push(makeBlock('TEXT', { markdown: spec.summary }));
  }

  for (const obj of spec.learning_objectives ?? []) {
    blocks.push(makeBlock('TEXT', { markdown: `**Mục tiêu:** ${obj}` }));
  }

  // A callout to anchor the learner, then a placeholder for the deep content
  // that the LLM compiler will fill in.
  blocks.push(
    makeBlock('CALLOUT', {
      kind: 'tip',
      text: 'Phần nội dung chi tiết sẽ được biên soạn bởi BookCompiler.',
    }),
  );

  blocks.push(makeBlock('PLACEHOLDER', { reason: 'pending compilation' }));

  return blocks;
}

function makeBlock(type: BlockType, params: Record<string, unknown>): BookBlock {
  return {
    id: blockId(type),
    type,
    status: 'pending',
    params,
    payload: {},
  };
}

/** Enrich a TEXT block's payload with LLM-generated markdown (used by compiler). */
export function enrichTextBlock(block: BookBlock, markdown: string): BookBlock {
  if (block.type !== 'TEXT') return block;
  return {
    ...block,
    status: 'ready',
    payload: { ...block.payload, markdown },
  };
}
