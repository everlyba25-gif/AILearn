import { describe, it, expect, vi } from 'vitest';

const mockHistory = vi.fn();

vi.mock('@/services/co-writer-storage.service', () => ({
  coWriterStorage: { history: (...args: any[]) => mockHistory(...args) },
}));

const { GET } = await import('./route');
const { NextRequest } = await import('next/server');

const OP = {
  operation_id: 'op1',
  doc_id: 'd1',
  action: 'rewrite',
  source: null,
  instruction: null,
  original: 'a',
  edited: 'b',
  created_at: '2026-01-01T00:00:00.000Z',
};

describe('GET /api/co-writer/history (item #4)', () => {
  it('returns all operations when no docId is given', async () => {
    mockHistory.mockResolvedValue([OP]);
    const res = await GET(new NextRequest('http://x/api/co-writer/history'));
    expect(res.status).toBe(200);
    expect((await res.json()).operations).toEqual([OP]);
    expect(mockHistory).toHaveBeenCalledWith(undefined);
  });

  it('passes docId through to storage', async () => {
    mockHistory.mockResolvedValue([]);
    const res = await GET(new NextRequest('http://x/api/co-writer/history?docId=d1'));
    expect(mockHistory).toHaveBeenCalledWith('d1');
    expect((await res.json()).operations).toEqual([]);
  });

  it('does not throw when storage returns an empty list', async () => {
    mockHistory.mockResolvedValue([]);
    const res = await GET(new NextRequest('http://x/api/co-writer/history'));
    expect(res.status).toBe(200);
  });
});
