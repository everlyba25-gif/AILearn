import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { readFile } from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';

const execAsync = promisify(exec);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const docId = parseInt(id);
  if (isNaN(docId)) {
    return NextResponse.json({ error: 'Invalid document ID' }, { status: 400 });
  }

  try {
    const { rows } = await pool.query('SELECT * FROM documents WHERE id = $1', [docId]);
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    const doc = rows[0];
    const filePath = doc.file_path;
    const ext = path.extname(filePath).toLowerCase();

    // Check if client wants markdown conversion for office files
    const url = new URL(request.url);
    const convertOffice = url.searchParams.get('convert') === 'true';

    if (['.docx', '.xlsx', '.pptx'].includes(ext) || convertOffice) {
      // Reuse already parsed content/markdown if available in the database
      if (doc.content && doc.content.trim()) {
        console.log(`[ViewRoute] Returning cached markdown content for document ID: ${docId}`);
        return NextResponse.json({ markdown: doc.content });
      }

      // 1. Try Gemini LLM-based parser first if API key is set
      const hasApiKey = !!process.env.DOC_PARSER_API_KEY;
      if (hasApiKey && (ext === '.pdf' || convertOffice)) {
        try {
          const { parseDocumentToMarkdown } = await import('@/lib/ai/doc-parser');
          const markdown = await parseDocumentToMarkdown(filePath);
          return NextResponse.json({ markdown });
        } catch (err: any) {
          console.warn('[ViewRoute] LLM Parser failed, falling back to MarkItDown:', err);
        }
      }

      // 2. Fallback to MarkItDown Python script
      try {
        const pythonPath = '/Users/dmhoang/.gemini/antigravity/scratch/AILearn/backend/venv/bin/python';
        const safeFilePath = filePath.replace(/'/g, "'\\''");
        const command = `${pythonPath} -c "import sys; from markitdown import MarkItDown; md = MarkItDown(); sys.stdout.write(md.convert('${safeFilePath}').text_content)"`;
        
        const { stdout } = await execAsync(command);
        return NextResponse.json({ markdown: stdout });
      } catch (err: any) {
        console.error('MarkItDown conversion failed:', err);
        return NextResponse.json({ error: 'Conversion failed: ' + err.message }, { status: 500 });
      }
    }

    // Read file from disk
    const fileBuffer = await readFile(filePath);

    // Determine content type
    let contentType = 'application/octet-stream';
    if (ext === '.pdf') {
      contentType = 'application/pdf';
    } else if (ext === '.txt') {
      contentType = 'text/plain; charset=utf-8';
    } else if (ext === '.md') {
      contentType = 'text/markdown; charset=utf-8';
    } else if (ext === '.html' || ext === '.htm') {
      contentType = 'text/html; charset=utf-8';
    } else if (['.mp4', '.m4v', '.mov', '.webm', '.ogg'].includes(ext)) {
      contentType = `video/${ext.substring(1)}`;
    } else if (['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) {
      contentType = `image/${ext.substring(1) === 'jpeg' ? 'jpeg' : ext.substring(1) === 'jpg' ? 'jpeg' : ext.substring(1)}`;
    }

    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': 'inline',
      },
    });
  } catch (error: any) {
    console.error('Error viewing document:', error);
    return NextResponse.json({ error: 'Failed to read document' }, { status: 500 });
  }
}
