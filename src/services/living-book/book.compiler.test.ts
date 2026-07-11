import { describe, it, expect } from 'vitest';
import { generateBlocksForPage, enrichTextBlock } from './block.generators';
import { compilePage, BookCompilerQueue } from './book.compiler';
import { emptyBook } from './book.storage.service';
import type { Book } from './book.models';

describe('Block generators (Task 4)', () => {
  it('generateBlocksForPage() produces SECTION + TEXT + CALLOUT + PLACEHOLDER', () => {
    const blocks = generateBlocksForPage({
      title: 'Trang 1',
      summary: 'Tóm tắt ngắn',
      learning_objectives: ['Hiểu A'],
    });
    const types = blocks.map((b) => b.type);
    expect(types).toContain('SECTION');
    expect(types).toContain('TEXT');
    expect(types).toContain('CALLOUT');
    expect(types).toContain('PLACEHOLDER');
    expect(blocks.every((b) => b.status === 'pending' || b.status === 'ready')).toBe(true);
  });

  it('enrichTextBlock() sets payload.markdown and status ready', () => {
    const b = generateBlocksForPage({ title: 'x', summary: 's' }).find((x) => x.type === 'TEXT')!;
    const enriched = enrichTextBlock(b, '# Nội dung');
    expect(enriched.status).toBe('ready');
    expect((enriched.payload as any).markdown).toBe('# Nội dung');
  });
});

describe('BookCompiler (Task 4)', () => {
  const book = emptyBook('bk1', 'Sách', 'desc');
  book.spine = {
    chapters: [{ id: 'ch1', title: 'Chương 1', learning_objectives: [], summary: '', content_type: 'text', order: 0, page_ids: ['p1'] }],
    concept_graph: { nodes: [], edges: [] },
  };

  it('compilePage() enriches TEXT blocks via injected LLM and returns a ready page', async () => {
    const llm = async () => 'Nội dung chi tiết về chủ đề.';
    const page = await compilePage(book, 'ch1', { title: 'Trang 1', summary: 'tóm tắt' }, llm);
    expect(page.status).toBe('ready');
    expect(page.chapter_id).toBe('ch1');
    const text = page.blocks.find((b) => b.type === 'TEXT' && (b.payload as any).markdown);
    expect((text!.payload as any).markdown).toContain('Nội dung chi tiết');
  });

  it('compilePage() marks TEXT block error on LLM failure (fail-soft)', async () => {
    const llm = async () => {
      throw new Error('boom');
    };
    const page = await compilePage(book, 'ch1', { title: 'Trang 2', summary: 's' }, llm);
    const text = page.blocks.find((b) => b.type === 'TEXT' && b.status === 'error');
    expect(text).toBeTruthy();
    expect(text!.error).toBe('boom');
  });
});

describe('BookCompilerQueue (Task 4)', () => {
  it('priority pages compile before background pages', async () => {
    const order: string[] = [];
    const compile = async (_b: string, _c: string, spec: { title: string }) => {
      order.push(spec.title);
      return { id: spec.title } as any;
    };
    const queue = new BookCompilerQueue(compile, () => {});
    queue.enqueue('bk', 'ch', { title: 'bg-1' }, false);
    queue.enqueue('bk', 'ch', { title: 'bg-2' }, false);
    queue.enqueue('bk', 'ch', { title: 'priority', content_type: 'text' }, true);
    expect(queue.size()).toBe(3);
    await queue.run();
    expect(order[0]).toBe('priority');
    expect(queue.size()).toBe(0);
  });

  it('run() is idempotent under concurrent calls', async () => {
    const queue = new BookCompilerQueue(async () => ({ id: 'x' }) as any, () => {});
    queue.enqueue('bk', 'ch', { title: 'a' });
    await Promise.all([queue.run(), queue.run(), queue.run()]);
    expect(queue.isRunning()).toBe(false);
    expect(queue.size()).toBe(0);
  });
});
