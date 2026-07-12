/**
 * Living Book — Stage 4: Book Compiler + Background Queue (Task 4)
 *
 * Compiles each page of a book: builds blocks via the generators, then enriches
 * TEXT blocks through the LLM (injected, so testable). The BookCompilerQueue
 * runs compilation in the background with priority: pages explicitly requested
 * (the page the user is viewing) compile first, then remaining background pages.
 */

import { ai } from '@/lib/ai/ai-adapter';
import type { Book, Page } from './book.models';
import { generateBlocksForPage, enrichTextBlock, type PageSpec } from './block.generators';

export type LlmGenerate = (prompt: string, systemPrompt: string) => Promise<string>;

const COMPILE_SYSTEM_PROMPT = `Bạn là BookCompiler của AILearn. Viết nội dung Markdown rõ ràng, ngắn gọn, tiếng Việt, phù hợp cho một trang sách tương tác. Chỉ trả về Markdown, không giải thích.`;

/** Compile one page: build blocks and enrich TEXT blocks with the LLM. */
export async function compilePage(
  book: Book,
  chapterId: string,
  pageSpec: PageSpec,
  llm: LlmGenerate = (p, s) => ai.generate(p, s),
): Promise<Page> {
  const chapter = book.spine.chapters.find((c) => c.id === chapterId);
  const blocks = generateBlocksForPage(pageSpec);

  for (const block of blocks) {
    if (block.type === 'TEXT' && block.status === 'pending') {
      const baseMarkdown = (block.params.markdown as string) ?? pageSpec.summary ?? '';
      const prompt = `Chủ đề sách: ${book.title}\nChương: ${chapter?.title ?? ''}\nTrang: ${pageSpec.title}\nMở rộng nội dung sau thành đoạn văn Markdown hay:\n${baseMarkdown}`;
      try {
        const md = await llm(prompt, COMPILE_SYSTEM_PROMPT);
        Object.assign(block, enrichTextBlock(block, md));
      } catch (err) {
        block.status = 'error';
        block.error = err instanceof Error ? err.message : String(err);
      }
    }
  }

  // Generate bridge/transition text between blocks (Stage 4 bridge text)
  const BRIDGE_SYSTEM_PROMPT = `You are the Bridge/Transition writer. Given a short summary/hint of the previous block and the next block, write 1-2 short sentences in Vietnamese that smoothly connect the two. Keep it natural like a textbook connection paragraph. Return ONLY the plain transition text. No headings, code fences, or JSON.`;

  for (let i = 1; i < blocks.length; i++) {
    const prevBlock = blocks[i - 1];
    const nextBlock = blocks[i];
    const prevDesc = (prevBlock.payload?.markdown as string) ?? (prevBlock.params?.markdown as string) ?? `Khối ${prevBlock.type}`;
    const nextDesc = (nextBlock.payload?.markdown as string) ?? (nextBlock.params?.markdown as string) ?? `Khối ${nextBlock.type}`;
    try {
      const bridgePrompt = `Chương: ${chapter?.title ?? ''}\nKhối trước: ${prevDesc.slice(0, 100)}\nKhối sau: ${nextDesc.slice(0, 100)}\nViết câu chuyển tiếp:`;
      const bridgeText = await llm(bridgePrompt, BRIDGE_SYSTEM_PROMPT);
      if (bridgeText && bridgeText.trim()) {
        nextBlock.payload = nextBlock.payload || {};
        nextBlock.payload.bridge_text = bridgeText.trim();
      }
    } catch {
      // fail-soft
    }
  }

  const page: Page = {
    id: pageSpec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || `page-${chapterId}`,
    book_id: book.id,
    chapter_id: chapterId,
    title: pageSpec.title,
    blocks,
    status: 'ready',
    content_type: pageSpec.content_type ?? 'text',
  };
  return page;
}

// ─── Background compilation queue ─────────────────────────────────────────────

export type CompileFn = (bookId: string, chapterId: string, pageSpec: PageSpec) => Promise<Page | null>;

interface QueueItem {
  bookId: string;
  chapterId: string;
  pageSpec: PageSpec;
  priority: boolean; // true = user-visible page (inline), false = background
}

/**
 * A simple priority queue: user-visible pages drain before background pages.
 * `compile` is injected so callers can wire it to `compilePage`. The queue
 * serializes work; `onPage` is called with each compiled page for persistence.
 */
export class BookCompilerQueue {
  private queue: QueueItem[] = [];
  private running = false;

  constructor(
    private readonly compile: CompileFn,
    private readonly onPage: (page: Page) => void | Promise<void>,
  ) {}

  /** Enqueue a page. Priority pages are inserted at the front of the queue. */
  enqueue(bookId: string, chapterId: string, pageSpec: PageSpec, priority = false): void {
    const item: QueueItem = { bookId, chapterId, pageSpec, priority };
    if (priority) {
      // Insert before the first non-priority item.
      const idx = this.queue.findIndex((q) => !q.priority);
      if (idx === -1) this.queue.push(item);
      else this.queue.splice(idx, 0, item);
    } else {
      this.queue.push(item);
    }
  }

  size(): number {
    return this.queue.length;
  }

  isRunning(): boolean {
    return this.running;
  }

  /** Drain the queue. Safe to call repeatedly; concurrent calls share the loop. */
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift()!;
        const page = await this.compile(item.bookId, item.chapterId, item.pageSpec);
        if (page) await this.onPage(page);
      }
    } finally {
      this.running = false;
    }
  }
}
