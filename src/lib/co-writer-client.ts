/**
 * Client-side wrapper for the Co-Writer storage + edit APIs.
 * Isomorphic-safe: only used in the browser (the page is a client component).
 */

import type { CoWriterDoc, CoWriterDocPreview, CoWriterOp } from '@/services/co-writer-storage.service';
import type { EditAction } from '@/app/api/co-writer/edit/route';

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`CoWriter API ${res.status}`);
  return res.json() as Promise<T>;
}

export const coWriterClient = {
  async list(): Promise<CoWriterDocPreview[]> {
    const { docs } = await json<{ docs: CoWriterDocPreview[] }>(
      await fetch('/api/co-writer/documents'),
    );
    return docs;
  },
  async create(content = '', title?: string): Promise<string> {
    const { id } = await json<{ id: string }>(
      await fetch('/api/co-writer/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, title }),
      }),
    );
    return id;
  },
  async load(id: string): Promise<CoWriterDoc | null> {
    const res = await fetch(`/api/co-writer/documents/${id}`);
    if (res.status === 404) return null;
    const { doc } = await json<{ doc: CoWriterDoc }>(res);
    return doc;
  },
  async update(id: string, content: string, title?: string): Promise<CoWriterDoc> {
    const { doc } = await json<{ doc: CoWriterDoc }>(
      await fetch(`/api/co-writer/documents/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, title }),
      }),
    );
    return doc;
  },
  async remove(id: string): Promise<void> {
    await fetch(`/api/co-writer/documents/${id}`, { method: 'DELETE' });
  },
  async history(docId?: string): Promise<CoWriterOp[]> {
    const url = docId ? `/api/co-writer/history?docId=${encodeURIComponent(docId)}` : '/api/co-writer/history';
    const { operations } = await json<{ operations: CoWriterOp[] }>(await fetch(url));
    return operations;
  },
  /** Stream an edit operation; `onChunk` receives the cleaned edited_text. */
  async edit(
    params: {
      text: string;
      action: EditAction;
      instruction?: string;
      source?: 'rag' | 'web';
      projectId?: number;
      documentIds?: number[];
      docId?: string;
    },
    onChunk: (editedText: string) => void,
  ): Promise<{ operation_id: string }> {
    const res = await fetch('/api/co-writer/edit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.body) throw new Error('No response stream');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let operation_id = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';
      for (const ev of events) {
        const line = ev.replace(/^data: /, '').trim();
        if (!line) continue;
        const payload = JSON.parse(line);
        if (typeof payload.edited_text === 'string') onChunk(payload.edited_text);
        if (payload.operation_id) operation_id = payload.operation_id;
        if (payload.error) throw new Error(payload.error);
      }
    }
    return { operation_id };
  },
};
