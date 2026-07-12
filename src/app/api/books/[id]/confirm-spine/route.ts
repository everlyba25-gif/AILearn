import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/book-storage.service';
import { bookCompiler } from '@/services/book/book-compiler';
import { BookStatus, Page, PageStatus, Spine } from '@/types/book.types';

export const runtime = 'nodejs';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  const { id } = await ctx.params;
  try {
    const book = await bookStorage.loadBook(id);
    if (!book) {
      return NextResponse.json({ error: 'Book not found' }, { status: 404 });
    }

    const { spine: incomingSpine } = await req.json();
    let spine: Spine | null = null;
    if (incomingSpine) {
      spine = incomingSpine;
      await bookStorage.saveSpine(spine!);
    } else {
      spine = await bookStorage.loadSpine(id);
    }

    if (!spine) {
      return NextResponse.json({ error: 'Spine not found' }, { status: 400 });
    }

    // Create page shells for all chapters in the spine
    const pages: Page[] = [];
    for (const chapter of spine.chapters) {
      let page = await bookStorage.loadPage(book.id, 'pg_' + chapter.id);
      if (!page) {
        page = {
          id: 'pg_' + chapter.id,
          book_id: book.id,
          chapter_id: chapter.id,
          title: chapter.title,
          learning_objectives: chapter.learning_objectives || [],
          content_type: chapter.content_type,
          status: PageStatus.PENDING,
          order: chapter.order,
          blocks: [],
          links: [],
          created_at: Date.now(),
          updated_at: Date.now(),
        };
        await bookStorage.savePage(page);
      }
      chapter.page_ids = [page.id];
      pages.push(page);
    }

    // Save updated spine with page links
    await bookStorage.saveSpine(spine);

    book.status = BookStatus.COMPILING;
    book.page_count = pages.length;
    await bookStorage.saveBook(book);

    // Start background compilation of pages
    // We run it without awaiting so the API responds instantly
    (async () => {
      try {
        for (const page of pages) {
          const ch = spine!.chapters.find((c) => c.id === page.chapter_id);
          if (ch) {
            await bookCompiler.compilePage(book.id, ch, page, book.language);
          }
        }
        book.status = BookStatus.READY;
        await bookStorage.saveBook(book);
      } catch (err) {
        console.error('Background compilation failed for book:', book.id, err);
        book.status = BookStatus.ERROR;
        await bookStorage.saveBook(book);
      }
    })();

    return NextResponse.json({ book, spine, pages });
  } catch (error: any) {
    console.error('Failed to confirm spine:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
