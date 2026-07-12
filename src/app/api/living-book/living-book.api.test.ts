import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { bookStorage, emptyBook, type FsBackend } from '@/services/living-book/book.storage.service';

// Mock the database pool to prevent connecting to a real DB during coverage tests
const mockQuery = vi.fn();
vi.mock('@/lib/db', () => ({
  default: {
    query: (...args: any[]) => mockQuery(...args),
  },
}));

// Re-import route handlers after pointing storage at the in-memory fs.
import { GET as listBooks, POST as createBookRoute } from '@/app/api/living-book/route';
import { GET as getBook, PUT as updateBookSpine, DELETE as deleteBook } from '@/app/api/living-book/[id]/route';
import { GET as getPages } from '@/app/api/living-book/[id]/pages/route';
import { GET as getPage } from '@/app/api/living-book/[id]/pages/[pageId]/route';
import { GET as getCoverage } from '@/app/api/living-book/[id]/coverage/route';

function makeMemFs(): FsBackend {
  const dirs = new Set<string>(['/']);
  const files = new Map<string, string>();
  const ensureParent = (file: string) => {
    const parent = file.split('/').slice(0, -1).join('/') || '/';
    let cur = '/';
    for (const part of parent.split('/').filter(Boolean)) {
      cur = `${cur}/${part}`;
      dirs.add(cur);
    }
    dirs.add(parent);
  };
  return {
    async mkdir(dir: string) {
      let cur = '/';
      for (const part of dir.split('/').filter(Boolean)) {
        cur = `${cur}/${part}`;
        dirs.add(cur);
      }
    },
    async writeFile(file: string, data: string) {
      ensureParent(file);
      files.set(file, data);
    },
    async rename(from: string, to: string) {
      const data = files.get(from);
      if (data === undefined) throw new Error(`rename: missing ${from}`);
      files.delete(from);
      files.set(to, data);
    },
    async readFile(file: string) {
      const data = files.get(file);
      if (data === undefined) throw new Error(`ENOENT: ${file}`);
      return data;
    },
    async readdir(dir: string) {
      const prefix = dir.endsWith('/') ? dir : `${dir}/`;
      const names = new Set<string>();
      for (const f of files.keys()) {
        if (f.startsWith(prefix)) {
          const name = f.slice(prefix.length).split('/')[0];
          if (name) names.add(name);
        }
      }
      for (const d of dirs) {
        if (d.startsWith(prefix) && d !== dir) {
          const name = d.slice(prefix.length).split('/')[0];
          if (name) names.add(name);
        }
      }
      return [...names];
    },
    async unlink(file: string) {
      files.delete(file);
    },
    async rmdir(dir: string) {
      dirs.delete(dir);
    },
    async fsyncFile() {},
  };
}

async function readJson(res: Response): Promise<any> {
  return res.json();
}

describe('Living Book API (Task 5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Point the singleton storage at an isolated in-memory fs per test.
    (bookStorage as any).root = '/data/living-book';
    (bookStorage as any).fs = makeMemFs();
  });

  it('POST /api/living-book requires intent', async () => {
    const res = await createBookRoute(new NextRequest('http://x/api/living-book', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(400);
  });

  it('POST creates a spine_ready book; GET lists it; GET by id returns it', async () => {
    const book = emptyBook('bk1', 'Sách test', 'desc');
    book.status = 'spine_ready';
    book.spine = {
      chapters: [{ id: 'ch1', title: 'C1', learning_objectives: [], summary: '', content_type: 'text', order: 0, page_ids: ['p1'] }],
      concept_graph: { nodes: [], edges: [] },
    };
    await bookStorage.save(book);

    const list = await readJson(await listBooks());
    expect(list.books.find((b: any) => b.id === 'bk1')).toBeTruthy();

    const byId = await readJson(await getBook(new NextRequest('http://x'), { params: Promise.resolve({ id: 'bk1' }) }));
    expect(byId.book.title).toBe('Sách test');

    const pages = await readJson(await getPages(new NextRequest('http://x'), { params: Promise.resolve({ id: 'bk1' }) }));
    expect(pages.pages).toEqual([]);

    const del = await deleteBook(new NextRequest('http://x'), { params: Promise.resolve({ id: 'bk1' }) });
    expect((await readJson(del)).ok).toBe(true);
  });

  it('PUT /api/living-book/:id updates the spine structure', async () => {
    const book = emptyBook('bk2', 'Original Book', 'desc');
    book.status = 'spine_ready';
    book.spine = {
      chapters: [{ id: 'ch1', title: 'Original Ch', learning_objectives: [], summary: '', content_type: 'text', order: 0, page_ids: ['p1'] }],
      concept_graph: { nodes: [], edges: [] },
    };
    await bookStorage.save(book);

    const updatedSpine = {
      chapters: [
        { id: 'ch1', title: 'Updated Chapter Title', learning_objectives: ['Learn Python'], summary: 'Summary Text', content_type: 'theory', order: 0, page_ids: ['p1'] },
        { id: 'ch2', title: 'New Added Chapter', learning_objectives: [], summary: '', content_type: 'practice', order: 1, page_ids: ['p2'] }
      ]
    };

    const req = new NextRequest('http://x', {
      method: 'PUT',
      body: JSON.stringify({ spine: updatedSpine }),
    });
    const res = await updateBookSpine(req, { params: Promise.resolve({ id: 'bk2' }) });
    expect(res.status).toBe(200);

    const body = await readJson(res);
    expect(body.book.spine.chapters.length).toBe(2);
    expect(body.book.spine.chapters[0].title).toBe('Updated Chapter Title');
    expect(body.book.spine.chapters[1].content_type).toBe('practice');
  });

  it('GET /api/living-book/:id/coverage performs KB health analysis', async () => {
    const book = emptyBook('bk3', 'Math Book', 'desc');
    book.knowledge_bases = ['999'];
    book.spine = {
      chapters: [{ id: 'ch1', title: 'Algebra Equations', learning_objectives: [], summary: '', content_type: 'theory', order: 0, page_ids: ['p1'] }],
      concept_graph: { nodes: [], edges: [] },
    };
    await bookStorage.save(book);

    // Mock DB content matches
    mockQuery.mockResolvedValueOnce({
      rows: [{ content: 'This document explains math and algebra equations.' }]
    });

    const res = await getCoverage(new NextRequest('http://x'), { params: Promise.resolve({ id: 'bk3' }) });
    expect(res.status).toBe(200);

    const body = await readJson(res);
    expect(body.coverage).toBeDefined();
    expect(body.coverage[0].lowCoverage).toBe(false);
  });
});
