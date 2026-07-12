/**
 * Living Book — Data Models
 *
 * Book → Spine (chapters + concept graph) → Pages → Blocks.
 * Mirrors the architecture decided in STATE-living-book.md / SKILL.md.
 *
 * All shapes are plain JSON-serializable so they can be persisted to a
 * file-based manifest (see book.storage.service.ts) and streamed over the API.
 */

/** The 14 interactive block types the reader can render. */
export type BlockType =
  | 'TEXT'
  | 'CALLOUT'
  | 'QUIZ'
  | 'FLASH_CARD'
  | 'CODE'
  | 'FIGURE'
  | 'DEEP_DIVE'
  | 'ANIMATION'
  | 'INTERACTIVE_DEMO'
  | 'TIMELINE'
  | 'CONCEPT_GRAPH'
  | 'SECTION'
  | 'USER_NOTE'
  | 'PLACEHOLDER';

/** Every block type the engine knows about. Used by the compiler/validators. */
export const ALL_BLOCK_TYPES: BlockType[] = [
  'TEXT',
  'CALLOUT',
  'QUIZ',
  'FLASH_CARD',
  'CODE',
  'FIGURE',
  'DEEP_DIVE',
  'ANIMATION',
  'INTERACTIVE_DEMO',
  'TIMELINE',
  'CONCEPT_GRAPH',
  'SECTION',
  'USER_NOTE',
  'PLACEHOLDER',
];

export type BlockStatus = 'pending' | 'ready' | 'error';

/** A node in the concept graph (rendered as a Mermaid graph). */
export interface ConceptNode {
  id: string;
  label: string;
}

export interface ConceptEdge {
  from: string;
  to: string;
  label?: string;
}

export interface ConceptGraph {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

export interface Chapter {
  id: string;
  title: string;
  learning_objectives: string[];
  summary: string;
  content_type: string;
  order: number;
  page_ids: string[];
}

export interface Spine {
  chapters: Chapter[];
  concept_graph: ConceptGraph;
}

export interface BookBlock {
  id: string;
  type: BlockType;
  status: BlockStatus;
  params: Record<string, unknown>;
  payload: Record<string, unknown>;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface Page {
  id: string;
  book_id: string;
  chapter_id: string;
  title: string;
  blocks: BookBlock[];
  status: 'pending' | 'compiling' | 'ready';
  content_type: string;
  parent_page_id?: string;
}

export type BookStatus = 'draft' | 'spine_ready' | 'compiling' | 'ready';

export interface Book {
  id: string;
  title: string;
  description: string;
  status: BookStatus;
  chapter_count: number;
  page_count: number;
  knowledge_bases: string[];
  language: string;
  spine: Spine;
  pages: Page[];
  created_at: string;
  updated_at: string;
}

/** Outline proposed by the IdeationAgent before a Book is materialized. */
export interface BookProposal {
  title: string;
  description: string;
  chapters: Array<{
    title: string;
    learning_objectives: string[];
    summary: string;
    content_type: string;
    pages: Array<{ title: string; content_type: string }>;
  }>;
  concept_nodes: ConceptNode[];
  concept_edges: ConceptEdge[];
  knowledge_bases: string[];
  language: string;
}

export interface CoverageResult {
  chapterId: string;
  chapterTitle: string;
  coverageScore: number;
  lowCoverage: boolean;
  missingKeywords: string[];
}
