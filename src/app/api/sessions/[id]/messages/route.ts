import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/sessions/[id]/messages
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const sessionId = parseInt(id, 10);

    if (isNaN(sessionId)) {
      return NextResponse.json({ error: 'Invalid session ID' }, { status: 400 });
    }

    const { rows } = await pool.query(
      'SELECT id, role, content, thinking, source, created_at FROM tutor_messages WHERE session_id = $1 ORDER BY id ASC',
      [sessionId]
    );

    return NextResponse.json(rows);
  } catch (error: any) {
    console.error('[GET Messages Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE /api/sessions/[id]/messages?userMessageId=...&assistantMessageId=...
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const sessionId = parseInt(id, 10);

    if (isNaN(sessionId)) {
      return NextResponse.json({ error: 'Invalid session ID' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const userMsgId = searchParams.get('userMessageId');
    const assistantMsgId = searchParams.get('assistantMessageId');

    if (!userMsgId && !assistantMsgId) {
      return NextResponse.json({ error: 'Message IDs to delete are required' }, { status: 400 });
    }

    const idsToDelete: number[] = [];
    if (userMsgId) idsToDelete.push(parseInt(userMsgId, 10));
    if (assistantMsgId) idsToDelete.push(parseInt(assistantMsgId, 10));

    await pool.query(
      'DELETE FROM tutor_messages WHERE session_id = $1 AND id = ANY($2)',
      [sessionId, idsToDelete]
    );

    // If session has no more messages, we can optional keep it or delete it. The user wants to delete Q&A pairs specifically, so keeping the session empty is fine.
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[DELETE Messages Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST /api/sessions/[id]/messages
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const sessionId = parseInt(id, 10);
    if (isNaN(sessionId)) {
      return NextResponse.json({ error: 'Invalid session ID' }, { status: 400 });
    }

    const { role, content, thinking, source } = await request.json();

    if (!role || !content) {
      return NextResponse.json({ error: 'Role and content are required' }, { status: 400 });
    }

    const { rows } = await pool.query(
      `INSERT INTO tutor_messages (session_id, role, content, thinking, source)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, role, content, thinking, source, created_at`,
      [sessionId, role, content, thinking || null, source || 'cloud']
    );

    // Update session timestamp
    await pool.query(
      'UPDATE tutor_sessions SET updated_at = NOW() WHERE id = $1',
      [sessionId]
    );

    return NextResponse.json(rows[0]);
  } catch (error: any) {
    console.error('[POST Messages Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
