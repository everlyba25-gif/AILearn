/**
 * Living Book API — confirm a proposal & compile its pages.
 *
 * POST /api/living-book/:id/confirm
 *   -> materializes the spine (if still draft) and enqueues all pages for
 *      background compilation with priority, then returns the queue summary.
 */

import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/living-book/book.storage.service';
import { compileAndSavePage } from '@/services/living-book/book.engine';
import { BookCompilerQueue } from '@/services/living-book/book.compiler';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = await bookStorage.load(id);
  if (!book) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as { priorityPage?: string };
  const priorityPage = body.priorityPage;

  // Build a queue and enqueue every page (priority first if requested).
  const queue = new BookCompilerQueue(
    (bookId, chapterId, spec) => compileAndSavePage(bookId, chapterId, spec.title),
    () => {},
  );

  let enqueued = 0;
  for (const chapter of book.spine.chapters) {
    for (const pageId of chapter.page_ids) {
      const title = `Trang ${pageId}`;
      const isPriority = priorityPage === pageId;
      queue.enqueue(id, chapter.id, { title, content_type: chapter.content_type }, isPriority);
      enqueued += 1;
    }
  }

  // Run in the background; respond immediately so the client can poll.
  void queue.run().then(async () => {
    const refreshed = await bookStorage.load(id);
    if (refreshed) {
      await bookStorage.save({ ...refreshed, status: 'ready' });
    }
  });

  return NextResponse.json({
    ok: true,
    enqueued,
    status: 'compiling',
    priority: priorityPage ?? null,
  });
}
