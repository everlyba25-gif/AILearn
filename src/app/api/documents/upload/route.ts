import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads');

function getFileType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'].includes(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'txt') return 'txt';
  return ext || 'unknown';
}

const POLEDOC_URL = process.env.NEXT_PUBLIC_POLEDOC_URL || 'http://localhost:9023';

async function triggerPoledocProcessing(projectId: number, documentId: number) {
  // Fire and forget to prevent next.js HTTP headers timeout on long-running ingest tasks
  fetch(`${POLEDOC_URL}/api/projects/${projectId}/documents/${documentId}/process`, {
    method: 'POST',
  }).catch((e) => {
    console.error('Failed to trigger Poledoc processing:', e);
  });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const projectIdStr = formData.get('project_id') as string;
    const projectId = parseInt(projectIdStr);

    if (!file || isNaN(projectId)) {
      return NextResponse.json({ error: 'Missing file or project_id' }, { status: 400 });
    }

    const topicIdStr = formData.get('topic_id') as string;
    const topicId = topicIdStr ? parseInt(topicIdStr) : null;

    const dir = path.join(UPLOAD_DIR, String(projectId));
    await mkdir(dir, { recursive: true });
    const filePath = path.join(dir, file.name);
    const bytes = await file.arrayBuffer();
    await writeFile(filePath, Buffer.from(bytes));

    const fileType = getFileType(file.name);

    const { rows } = await pool.query(
      `INSERT INTO documents (project_id, topic_id, name, file_path, file_type, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')
       RETURNING *`,
      [projectId, topicId || null, file.name, filePath, fileType]
    );

    const doc = rows[0];

    await pool.query(
      `INSERT INTO ingestion_tasks (project_id, document_id, status)
       VALUES ($1, $2, 'pending')`,
      [projectId, doc.id]
    );

    triggerPoledocProcessing(projectId, doc.id);

    return NextResponse.json(doc);
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { error: 'Upload failed: ' + (error instanceof Error ? error.message : 'unknown') },
      { status: 500 }
    );
  }
}
