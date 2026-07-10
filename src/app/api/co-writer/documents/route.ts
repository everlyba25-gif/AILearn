/**
 * Co-Writer Documents API — bridge between the client UI (Task 3) and the
 * server-side storage service (Task 1).
 *
 * GET  /api/co-writer/documents        -> list previews (newest first)
 * POST /api/co-writer/documents        -> create { content?, title? } -> { id }
 */

import { NextRequest, NextResponse } from 'next/server';
import { coWriterStorage } from '@/services/co-writer-storage.service';

export const runtime = 'nodejs';

export async function GET() {
  const docs = await coWriterStorage.list();
  return NextResponse.json({ docs });
}

export async function POST(req: NextRequest) {
  let body: { content?: string; title?: string } = {};
  try {
    body = await req.json();
  } catch {
    // empty body is fine — create blank doc
  }
  const doc = await coWriterStorage.create(body.content ?? '', body.title);
  return NextResponse.json({ id: doc.id, doc });
}
