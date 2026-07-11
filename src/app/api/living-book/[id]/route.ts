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

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await bookStorage.delete(id);
  return NextResponse.json({ ok: true });
}
