import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const chunkId = parseInt(id, 10);
    if (isNaN(chunkId)) {
      return NextResponse.json({ error: 'Invalid chunk ID' }, { status: 400 });
    }

    const query = `
      SELECT 
        c.id, 
        c.content, 
        c.page_number, 
        d.name as document_name 
      FROM document_chunks c 
      JOIN documents d ON c.document_id = d.id 
      WHERE c.id = $1
    `;

    const { rows } = await pool.query(query, [chunkId]);

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Chunk not found' }, { status: 404 });
    }

    return NextResponse.json(rows[0]);
  } catch (error: any) {
    console.error('Error fetching chunk details:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
