import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/book-storage.service';

export const runtime = 'nodejs';

interface RouteContext {
  params: Promise<{ id: string; pageId: string }>;
}

export async function GET(req: NextRequest, ctx: RouteContext) {
  const { id, pageId } = await ctx.params;
  const page = await bookStorage.loadPage(id, pageId);
  if (!page) {
    return NextResponse.json({ error: 'Page not found' }, { status: 404 });
  }
  return NextResponse.json({ page });
}
