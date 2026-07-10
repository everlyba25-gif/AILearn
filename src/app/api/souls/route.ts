import { NextRequest, NextResponse } from 'next/server';
import { createSoul, ensureSeeded, listSouls } from '@/lib/souls';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/souls -> list all tutor personalities.
export async function GET() {
  try {
    const souls = ensureSeeded();
    return NextResponse.json(souls);
  } catch (error: any) {
    console.error('[GET Souls Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST /api/souls -> create a new tutor personality.
// Accepts either structured fields, or a raw `markdown` document that is
// persisted verbatim (so users can author the full .md file in a Markdown editor).
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      id,
      name,
      system_prompt,
      avatar,
      description,
      memory_path,
      body: mdBody,
      markdown
    } = body || {};

    if (!markdown && (!id || !name || !system_prompt)) {
      return NextResponse.json(
        { error: 'id, name and system_prompt are required (or provide a full markdown document)' },
        { status: 400 }
      );
    }

    const soul = createSoul({
      id: String(id),
      name: String(name),
      system_prompt: String(system_prompt),
      avatar: avatar !== undefined ? String(avatar) : undefined,
      description: description !== undefined ? String(description) : undefined,
      memory_path: memory_path !== undefined ? String(memory_path) : undefined,
      body: mdBody !== undefined ? String(mdBody) : undefined,
      markdown: markdown !== undefined ? String(markdown) : undefined
    });

    return NextResponse.json(soul, { status: 201 });
  } catch (error: any) {
    console.error('[POST Souls Error]', error);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
