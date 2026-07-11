/**
 * Co-Writer Document by-id API — Task 3 bridge.
 *
 * GET    /api/co-writer/documents/:id        -> { doc }
 * PUT    /api/co-writer/documents/:id        -> { content, title? } -> { doc }
 * DELETE /api/co-writer/documents/:id        -> { ok: true }
 */

import { NextRequest, NextResponse } from 'next/server';
import { coWriterStorage } from '@/services/co-writer-storage.service';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await coWriterStorage.load(id);
  if (!doc) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ doc });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { content?: string; title?: string };
  if (typeof body.content !== 'string') {
    return NextResponse.json({ error: '`content` is required' }, { status: 400 });
  }
  try {
    const doc = await coWriterStorage.update(id, body.content, body.title);
    return NextResponse.json({ doc });
  } catch {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await coWriterStorage.delete(id);
  return NextResponse.json({ ok: true });
}
