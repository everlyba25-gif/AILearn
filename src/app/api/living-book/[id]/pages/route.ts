/**
 * Living Book API — pages collection for a book.
 *
 * GET /api/living-book/:id/pages  -> { pages: Page[] }
 */

import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/living-book/book.storage.service';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = await bookStorage.load(id);
  if (!book) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ pages: book.pages });
}
