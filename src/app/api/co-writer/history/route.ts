/**
 * Co-Writer Operation History API (item #4).
 *
 * GET /api/co-writer/history?docId=<id>  -> { operations: CoWriterOp[] }
 * Returns recorded edit operations newest-first, optionally filtered by document.
 */

import { NextRequest, NextResponse } from 'next/server';
import { coWriterStorage } from '@/services/co-writer-storage.service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const docId = req.nextUrl.searchParams.get('docId') ?? undefined;
  const operations = await coWriterStorage.history(docId);
  return NextResponse.json({ operations });
}
