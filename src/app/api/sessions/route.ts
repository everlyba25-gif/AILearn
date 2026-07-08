import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/sessions?mode=...
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('mode');

  if (!mode) {
    return NextResponse.json({ error: 'Mode is required' }, { status: 400 });
  }

  try {
    const { rows } = await pool.query(
      'SELECT id, title, mode, project_id, document_id, created_at FROM tutor_sessions WHERE mode = $1 ORDER BY updated_at DESC',
      [mode]
    );
    return NextResponse.json(rows);
  } catch (error: any) {
    console.error('[GET Sessions Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST /api/sessions
export async function POST(request: NextRequest) {
  try {
    const { title, mode, projectId, documentId } = await request.json();

    if (!title || !mode) {
      return NextResponse.json({ error: 'Title and mode are required' }, { status: 400 });
    }

    const { rows } = await pool.query(
      `INSERT INTO tutor_sessions (title, mode, project_id, document_id) 
       VALUES ($1, $2, $3, $4) 
       RETURNING id, title, mode, project_id, document_id, created_at`,
      [title, mode, projectId || null, documentId || null]
    );

    return NextResponse.json(rows[0]);
  } catch (error: any) {
    console.error('[POST Sessions Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
