/**
 * Living Book — Engine (orchestrates stages 1→4)
 *
 * A single entry point for the API routes: propose → synthesize spine →
 * materialize Book → compile pages. LLM boundaries are injected for testability.
 */

import { randomUUID } from 'crypto';
import type { Book, BookProposal, Page } from './book.models';
import { emptyBook, BookStorage } from './book.storage.service';
import { IdeationAgent, type LlmGenerate } from './ideation.agent';
import { synthesizeSpine } from './spine.synthesizer';
import { compilePage } from './book.compiler';

export interface EngineDeps {
  storage?: BookStorage;
  llm?: LlmGenerate;
}

/** Stage 1+2: ideate a proposal and turn it into a persisted draft Book. */
export async function createBook(
  intent: string,
  deps: EngineDeps = {},
): Promise<{ book: Book; proposal: BookProposal }> {
  const agent = deps.llm ? new IdeationAgent(deps.llm) : new IdeationAgent();
  const proposal = await agent.propose({ intent });
  return finalizeProposal(proposal, deps);
}

/** Stage 1+2 from an already-known proposal (used after user confirms edits). */
export async function finalizeProposal(
  proposal: BookProposal,
  deps: EngineDeps = {},
): Promise<{ book: Book; proposal: BookProposal }> {
  const storage = deps.storage ?? new BookStorage();
  const id = randomUUID().replace(/-/g, '').slice(0, 12);
  const book = emptyBook(id, proposal.title, proposal.description, proposal.language);
  book.knowledge_bases = proposal.knowledge_bases;
  book.spine = synthesizeSpine(proposal);
  book.chapter_count = book.spine.chapters.length;
  book.page_count = book.spine.chapters.reduce((n, c) => n + c.page_ids.length, 0);
  book.status = 'spine_ready';
  const saved = await storage.save(book);
  return { book: saved, proposal };
}

/** Compile a single (priority) page and persist it onto the book. */
export async function compileAndSavePage(
  bookId: string,
  chapterId: string,
  pageTitle: string,
  deps: EngineDeps = {},
): Promise<Page | null> {
  const storage = deps.storage ?? new BookStorage();
  const llm = deps.llm ?? ((p, s) => compilePageLlmFallback(p, s));
  const book = await storage.load(bookId);
  if (!book) return null;
  const chapter = book.spine.chapters.find((c) => c.id === chapterId);
  if (!chapter) return null;
  const page = await compilePage(
    book,
    chapterId,
    { title: pageTitle, summary: chapter.summary, learning_objectives: chapter.learning_objectives, content_type: chapter.content_type },
    llm,
  );
  const next: Book = {
    ...book,
    pages: [...book.pages.filter((p) => p.id !== page.id), page],
    status: book.pages.length + 1 >= book.page_count ? 'ready' : book.status === 'draft' ? 'compiling' : book.status,
  };
  await storage.save(next);
  return page;
}

/** Fallback LLM used when no deps.llm is provided (dev mode). */
async function compilePageLlmFallback(prompt: string, _system: string): Promise<string> {
  return `[Mock] Nội dung biên soạn cho: ${prompt.slice(0, 80)}`;
}
