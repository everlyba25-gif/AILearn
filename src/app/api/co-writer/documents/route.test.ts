import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockList = vi.fn();
const mockCreate = vi.fn();
const mockLoad = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();

vi.mock('@/services/co-writer-storage.service', () => ({
  coWriterStorage: {
    list: () => mockList(),
    create: (content: string, title?: string) => mockCreate(content, title),
    load: (id: string) => mockLoad(id),
    update: (id: string, content: string, title?: string) => mockUpdate(id, content, title),
    delete: (id: string) => mockDelete(id),
  },
}));

import { GET as listDocs, POST as createDoc } from './route';
import { GET as loadDoc, PUT as updateDoc, DELETE as deleteDoc } from './[id]/route';

const sampleDoc = {
  id: 'd1',
  title: 'Doc 1',
  content: 'Content 1',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('Co-Writer Documents API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/co-writer/documents lists document previews', async () => {
    mockList.mockResolvedValue([sampleDoc]);
    const res = await listDocs();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ docs: [sampleDoc] });
  });

  it('POST /api/co-writer/documents creates a new document', async () => {
    mockCreate.mockResolvedValue(sampleDoc);
    const req = new NextRequest('http://x', {
      method: 'POST',
      body: JSON.stringify({ content: 'Content 1', title: 'Doc 1' }),
    });
    const res = await createDoc(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'd1', doc: sampleDoc });
    expect(mockCreate).toHaveBeenCalledWith('Content 1', 'Doc 1');
  });

  it('GET /api/co-writer/documents/:id loads document details', async () => {
    mockLoad.mockResolvedValue(sampleDoc);
    const res = await loadDoc(new NextRequest('http://x'), { params: Promise.resolve({ id: 'd1' }) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ doc: sampleDoc });
    expect(mockLoad).toHaveBeenCalledWith('d1');
  });

  it('GET /api/co-writer/documents/:id returns 404 if not found', async () => {
    mockLoad.mockResolvedValue(null);
    const res = await loadDoc(new NextRequest('http://x'), { params: Promise.resolve({ id: 'nope' }) });
    expect(res.status).toBe(404);
  });

  it('PUT /api/co-writer/documents/:id updates document details', async () => {
    mockUpdate.mockResolvedValue({ ...sampleDoc, content: 'Updated content' });
    const req = new NextRequest('http://x', {
      method: 'PUT',
      body: JSON.stringify({ content: 'Updated content', title: 'Doc 1' }),
    });
    const res = await updateDoc(req, { params: Promise.resolve({ id: 'd1' }) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ doc: { ...sampleDoc, content: 'Updated content' } });
    expect(mockUpdate).toHaveBeenCalledWith('d1', 'Updated content', 'Doc 1');
  });

  it('DELETE /api/co-writer/documents/:id deletes document', async () => {
    mockDelete.mockResolvedValue(undefined);
    const res = await deleteDoc(new NextRequest('http://x'), { params: Promise.resolve({ id: 'd1' }) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockDelete).toHaveBeenCalledWith('d1');
  });
});
