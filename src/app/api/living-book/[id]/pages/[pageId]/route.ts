/**
 * Living Book API — single page + its blocks.
 *
 * GET /api/living-book/:id/pages/:pageId  -> { page } (404 if not compiled yet)
 */

import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/living-book/book.storage.service';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string }> },
) {
  const { id, pageId } = await params;
  const book = await bookStorage.load(id);
  if (!book) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const page = book.pages.find((p) => p.id === pageId);
  if (!page) return NextResponse.json({ error: 'page not compiled yet' }, { status: 404 });
  return NextResponse.json({ page });
}
