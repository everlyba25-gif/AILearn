import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const documentId = parseInt(id);
    await pool.query(
      `UPDATE ingestion_tasks SET status = 'pending', error_message = NULL, updated_at = NOW()
       WHERE document_id = $1`,
      [documentId]
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to requeue ingestion' }, { status: 500 });
  }
}
