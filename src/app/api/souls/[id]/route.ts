import { NextRequest, NextResponse } from 'next/server';
import { deleteSoul, updateSoul } from '@/lib/souls';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// DELETE /api/souls/:id -> delete a tutor personality and its memory.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ok = deleteSoul(id);
    if (!ok) {
      return NextResponse.json({ error: 'Soul not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id });
  } catch (error: any) {
    console.error('[DELETE Soul Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT /api/souls/:id -> edit/update an existing tutor personality.
// Accepts structured fields, or a raw `markdown` document (the full .md file
// authored in the Markdown editor) which is persisted verbatim.
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const {
      name,
      system_prompt,
      avatar,
      description,
      memory_path,
      body: mdBody,
      markdown
    } = body || {};

    const patch: Record<string, unknown> = {};
    if (name !== undefined) patch.name = String(name);
    if (system_prompt !== undefined) patch.system_prompt = String(system_prompt);
    if (avatar !== undefined) patch.avatar = String(avatar);
    if (description !== undefined) patch.description = String(description);
    if (memory_path !== undefined) patch.memory_path = String(memory_path);
    if (mdBody !== undefined) patch.body = String(mdBody);
    if (markdown !== undefined) patch.markdown = String(markdown);

    const updated = updateSoul(id, patch as any);
    return NextResponse.json(updated);
  } catch (error: any) {
    console.error('[PUT Soul Error]', error);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
