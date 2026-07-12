export enum BookStatus {
  DRAFT = 'draft',
  SPINE_READY = 'spine_ready',
  COMPILING = 'compiling',
  READY = 'ready',
  ERROR = 'error',
  ARCHIVED = 'archived'
}

export enum PageStatus {
  PENDING = 'pending',
  PLANNING = 'planning',
  GENERATING = 'generating',
  READY = 'ready',
  PARTIAL = 'partial',
  ERROR = 'error'
}

export enum BlockStatus {
  PENDING = 'pending',
  GENERATING = 'generating',
  READY = 'ready',
  ERROR = 'error',
  HIDDEN = 'hidden'
}

export enum BlockType {
  TEXT = 'text',
  CALLOUT = 'callout',
  QUIZ = 'quiz',
  USER_NOTE = 'user_note',
  FIGURE = 'figure',
  INTERACTIVE = 'interactive',
  ANIMATION = 'animation',
  CODE = 'code',
  TIMELINE = 'timeline',
  FLASH_CARDS = 'flash_cards',
  DEEP_DIVE = 'deep_dive',
  SECTION = 'section',
  CONCEPT_GRAPH = 'concept_graph'
}

export enum ContentType {
  THEORY = 'theory',
  DERIVATION = 'derivation',
  HISTORY = 'history',
  PRACTICE = 'practice',
  CONCEPT = 'concept',
  OVERVIEW = 'overview'
}

export interface ChatMessageSnapshot {
  role: string;
  content: string;
  created_at: number;
}

export interface NotebookRef {
  notebook_id: string;
  record_ids: string[];
}

export interface ChatSelection {
  session_id: string;
  message_ids: number[];
}

export interface BookInputs {
  user_intent: string;
  chat_session_id?: string;
  chat_selections?: ChatSelection[];
  chat_history?: ChatMessageSnapshot[];
  notebook_refs?: NotebookRef[];
  knowledge_bases?: string[];
  language: string;
  captured_at: number;
}

export interface BookProposal {
  title: string;
  description: string;
  scope: string;
  target_level: string;
  estimated_chapters: number;
  rationale: string;
}

export interface SourceAnchor {
  kind: string; // 'kb' | 'notebook' | 'chat' | 'web' | 'manual'
  ref: string; // doc id, notebook record id, message id...
  snippet: string;
}

export interface Chapter {
  id: string;
  title: string;
  learning_objectives: string[];
  content_type: ContentType;
  source_anchors: SourceAnchor[];
  prerequisites: string[];
  page_ids: string[];
  summary: string;
  order: number;
}

export interface ConceptNode {
  id: string;
  label: string;
  chapter_id: string;
  description?: string;
  weight?: number;
}

export interface ConceptEdge {
  src: string;
  dst: string;
  relation: string; // 'depends_on' | 'extends' | 'related'
  rationale?: string;
}

export interface ConceptGraph {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

export interface Spine {
  book_id: string;
  chapters: Chapter[];
  version: number;
  updated_at: number;
  concept_graph: ConceptGraph;
  exploration_summary?: string;
}

export interface SourceChunk {
  chunk_id: string;
  kb_name: string;
  source: string;
  ref: string;
  text: string;
  score: number;
  query: string;
  metadata?: Record<string, any>;
}

export interface ExplorationReport {
  book_id: string;
  queries: string[];
  chunks: SourceChunk[];
  summary: string;
  coverage: Record<string, number>;
  candidate_concepts: string[];
  notes: string[];
  created_at: number;
}

export interface Block {
  id: string;
  type: BlockType;
  status: BlockStatus;
  title: string;
  params: Record<string, any>;
  payload: Record<string, any>;
  source_anchors: SourceAnchor[];
  metadata: Record<string, any>;
  error?: string;
  created_at: number;
  updated_at: number;
}

export interface PageLink {
  target_page_id: string;
  relation: string;
  label?: string;
}

export interface Page {
  id: string;
  book_id: string;
  chapter_id: string;
  title: string;
  learning_objectives: string[];
  content_type: ContentType;
  status: PageStatus;
  order: number;
  blocks: Block[];
  links: PageLink[];
  parent_page_id?: string;
  error?: string;
  created_at: number;
  updated_at: number;
}

export interface QuizAttempt {
  block_id: string;
  page_id: string;
  question_id?: string;
  user_answer: string;
  is_correct: boolean;
  timestamp: number;
}

export interface Progress {
  book_id: string;
  current_page_id?: string;
  visited_page_ids: string[];
  bookmarked_page_ids: string[];
  quiz_attempts: QuizAttempt[];
  weak_chapters: string[];
  score: number;
  updated_at: number;
}

export interface Book {
  id: string;
  title: string;
  description: string;
  status: BookStatus;
  proposal?: BookProposal;
  knowledge_bases: string[];
  language: string;
  page_count: number;
  chapter_count: number;
  created_at: number;
  updated_at: number;
  metadata?: Record<string, any>;
  kb_fingerprints?: Record<string, string>;
  stale_page_ids?: string[];
}
