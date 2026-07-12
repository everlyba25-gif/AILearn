import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/living-book/book.storage.service';
import { checkBookKbCoverage } from '@/services/living-book/kb-health.service';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = await bookStorage.load(id);
  if (!book) return NextResponse.json({ error: 'not found' }, { status: 404 });

  try {
    const coverage = await checkBookKbCoverage(book);
    return NextResponse.json({ coverage });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'failed to check coverage' },
      { status: 500 },
    );
  }
}
