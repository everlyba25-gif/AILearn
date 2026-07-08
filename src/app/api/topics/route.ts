import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

interface TopicRow {
  id: number;
  uid: string;
  name: string;
  type: string;
  parent_id: number | null;
  color: string;
  path: string;
  expanded: boolean;
  sort_order: number;
  project_id: number | null;
  created_at: string;
  updated_at: string;
}

export async function GET() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS topics (
        id SERIAL PRIMARY KEY,
        uid VARCHAR(64) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        type VARCHAR(16) NOT NULL DEFAULT 'topic',
        parent_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        color VARCHAR(16) DEFAULT '#3b82f6',
        path TEXT NOT NULL,
        expanded BOOLEAN DEFAULT true,
        sort_order INTEGER DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await pool.query('CREATE INDEX IF NOT EXISTS idx_topics_parent ON topics(parent_id)');

    const { rows } = await pool.query<TopicRow>(
      'SELECT * FROM topics ORDER BY parent_id NULLS FIRST, sort_order, created_at'
    );

    const tree = buildTree(rows);

    return NextResponse.json(tree);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to load topics' }, { status: 500 });
  }
}

function buildTree(rows: TopicRow[]): any[] {
  const map = new Map<number, any>();
  const roots: any[] = [];

  for (const row of rows) {
    map.set(row.id, {
      id: row.uid,
      name: row.name,
      type: row.type,
      color: row.color,
      path: row.path,
      expanded: row.expanded,
      children: [],
      _dbId: row.id,
      _parentId: row.parent_id,
      projectId: row.project_id ? String(row.project_id) : undefined,
    });
  }

  for (const row of rows) {
    const node = map.get(row.id)!;
    if (row.parent_id && map.has(row.parent_id)) {
      map.get(row.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { uid, name, type, parent_id, color, path, expanded, project_id } = body;

    const { rows } = await pool.query<TopicRow>(
      `INSERT INTO topics (uid, name, type, parent_id, color, path, expanded, project_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [uid, name, type || 'topic', parent_id || null, color || '#3b82f6', path || '/', expanded ?? true, project_id || null]
    );

    return NextResponse.json(rows[0]);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create topic' }, { status: 500 });
  }
}
