/**
 * Living Book API — collection endpoints.
 *
 * GET  /api/living-book        -> list book previews
 * POST /api/living-book        -> create from intent { intent } -> { book, proposal }
 */

import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/living-book/book.storage.service';
import { createBook } from '@/services/living-book/book.engine';

export const runtime = 'nodejs';

export async function GET() {
  const books = await bookStorage.list();
  return NextResponse.json({ books });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { intent?: string };
  if (!body.intent || typeof body.intent !== 'string') {
    return NextResponse.json({ error: '`intent` is required' }, { status: 400 });
  }
  try {
    const { book, proposal } = await createBook(body.intent);
    return NextResponse.json({ book, proposal });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ideation failed' },
      { status: 500 },
    );
  }
}
