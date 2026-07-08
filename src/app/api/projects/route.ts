import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { rows } = await pool.query('SELECT id, name, description FROM projects ORDER BY id');
    return NextResponse.json(rows);
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to list projects: ' + (error instanceof Error ? error.message : 'unknown') },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, description } = body;

    if (!name) {
      return NextResponse.json({ error: 'Missing name' }, { status: 400 });
    }

    const { rows } = await pool.query(
      `INSERT INTO projects (name, description) VALUES ($1, $2) RETURNING id, name, description`,
      [name, description || '']
    );

    return NextResponse.json(rows[0]);
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create project: ' + (error instanceof Error ? error.message : 'unknown') },
      { status: 500 }
    );
  }
}
