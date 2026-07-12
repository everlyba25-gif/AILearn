import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/book-storage.service';
import { bookCompiler } from '@/services/book/book-compiler';

export const runtime = 'nodejs';

interface RouteContext {
  params: Promise<{ id: string; pageId: string }>;
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  const { id, pageId } = await ctx.params;
  try {
    const book = await bookStorage.loadBook(id);
    const spine = await bookStorage.loadSpine(id);
    const page = await bookStorage.loadPage(id, pageId);

    if (!book || !spine || !page) {
      return NextResponse.json({ error: 'Book, spine, or page not found' }, { status: 404 });
    }

    const chapter = spine.chapters.find((c) => c.id === page.chapter_id);
    if (!chapter) {
      return NextResponse.json({ error: 'Chapter not found in spine' }, { status: 404 });
    }

    const compiledPage = await bookCompiler.compilePage(book.id, chapter, page, book.language);

    return NextResponse.json({ page: compiledPage });
  } catch (error: any) {
    console.error('Failed to compile page:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
