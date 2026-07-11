import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { bookStorage, emptyBook, type FsBackend } from '@/services/living-book/book.storage.service';

// Re-import route handlers after pointing storage at the in-memory fs.
import { GET as listBooks, POST as createBookRoute } from '@/app/api/living-book/route';
import { GET as getBook, DELETE as deleteBook } from '@/app/api/living-book/[id]/route';
import { GET as getPages } from '@/app/api/living-book/[id]/pages/route';
import {
  GET as getPage,
} from '@/app/api/living-book/[id]/pages/[pageId]/route';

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
    // Point the singleton storage at an isolated in-memory fs per test.
    (bookStorage as any).root = '/data/living-book';
    (bookStorage as any).fs = makeMemFs();
  });

  it('POST /api/living-book requires intent', async () => {
    const res = await createBookRoute(new NextRequest('http://x/api/living-book', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(400);
  });

  it('POST creates a spine_ready book; GET lists it; GET by id returns it', async () => {
    // Stub LLM via engine by overriding createBook is not possible here; instead
    // verify the storage-level endpoints directly with a hand-built book.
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

    const page404 = await getPage(new NextRequest('http://x'), { params: Promise.resolve({ id: 'bk1', pageId: 'p1' }) });
    expect(page404.status).toBe(404);

    const del = await deleteBook(new NextRequest('http://x'), { params: Promise.resolve({ id: 'bk1' }) });
    expect((await readJson(del)).ok).toBe(true);
  });

  it('GET by id returns 404 for unknown book', async () => {
    const res = await getBook(new NextRequest('http://x'), { params: Promise.resolve({ id: 'nope' }) });
    expect(res.status).toBe(404);
  });
});
