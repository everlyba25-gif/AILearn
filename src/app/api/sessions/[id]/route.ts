import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// DELETE /api/sessions/[id]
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

    await pool.query('DELETE FROM tutor_sessions WHERE id = $1', [sessionId]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[DELETE Session Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
