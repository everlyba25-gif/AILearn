import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  if (!projectId) {
    return NextResponse.json([]);
  }

  try {
    const { rows } = await pool.query(
      'SELECT id, project_id, topic_id, name, file_type, status, error_message, created_at FROM documents WHERE project_id = $1 ORDER BY created_at DESC',
      [parseInt(projectId)]
    );
    return NextResponse.json(rows);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to list documents' }, { status: 500 });
  }
}
