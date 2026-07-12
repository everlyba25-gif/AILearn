import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/book-storage.service';

export const runtime = 'nodejs';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, ctx: RouteContext) {
  const { id } = await ctx.params;
  const book = await bookStorage.loadBook(id);
  if (!book) {
    return NextResponse.json({ error: 'Book not found' }, { status: 404 });
  }

  const spine = await bookStorage.loadSpine(id);
  const pages = await bookStorage.listPages(id);
  const progress = await bookStorage.loadProgress(id);

  return NextResponse.json({
    book,
    spine,
    pages,
    progress,
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext) {
  const { id } = await ctx.params;
  const book = await bookStorage.loadBook(id);
  if (!book) {
    return NextResponse.json({ error: 'Book not found' }, { status: 404 });
  }
  await bookStorage.deleteBook(id);
  return NextResponse.json({ success: true });
}
