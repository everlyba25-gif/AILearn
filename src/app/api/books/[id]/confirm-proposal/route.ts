import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/book-storage.service';
import { spineSynthesizer } from '@/services/book/spine-synthesizer';
import { BookStatus } from '@/types/book.types';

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

    const { proposal } = await req.json();
    if (proposal) {
      book.proposal = proposal;
      book.title = proposal.title || book.title;
      book.description = proposal.description || book.description;
    }

    if (!book.proposal) {
      return NextResponse.json({ error: 'Book has no proposal' }, { status: 400 });
    }

    // Step 2: Synthesize Spine
    const spine = await spineSynthesizer.synthesize(book.id, book.proposal, book.language);
    book.chapter_count = spine.chapters.length;
    book.status = BookStatus.SPINE_READY;

    await bookStorage.saveBook(book);
    await bookStorage.saveSpine(spine);

    return NextResponse.json({ book, spine });
  } catch (error: any) {
    console.error('Failed to confirm proposal:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
