/**
 * Living Book API — by-id endpoints.
 *
 * GET    /api/living-book/:id          -> { book }
 * DELETE /api/living-book/:id          -> { ok: true }
 */

import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/living-book/book.storage.service';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = await bookStorage.load(id);
  if (!book) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ book });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = await bookStorage.load(id);
  if (!book) return NextResponse.json({ error: 'not found' }, { status: 404 });

  try {
    const body = await req.json();
    const { spine } = body;
    if (!spine || !Array.isArray(spine.chapters)) {
      return NextResponse.json({ error: 'invalid spine structure' }, { status: 400 });
    }

    const updatedBook = {
      ...book,
      spine,
      chapter_count: spine.chapters.length,
      page_count: spine.chapters.reduce((n: number, c: any) => n + (c.page_ids?.length || 0), 0),
    };

    await bookStorage.save(updatedBook);
    return NextResponse.json({ book: updatedBook });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'failed to update spine' },
      { status: 500 },
    );
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await bookStorage.delete(id);
  return NextResponse.json({ ok: true });
}
