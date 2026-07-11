import { describe, it, expect, beforeEach } from 'vitest';
import {
  BookStorage,
  emptyBook,
  type FsBackend,
} from './book.storage.service';
import type { Book } from './book.models';

/** Minimal in-memory fs backend so the storage service is fully testable. */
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
    async fsyncFile() {
      /* no-op for in-memory */
    },
  };
}

describe('BookStorage (Task 1)', () => {
  let storage: BookStorage;

  beforeEach(() => {
    storage = new BookStorage('/data/living-book', makeMemFs());
  });

  it('save() + load() round-trips a full Book tree', async () => {
    const book = emptyBook('bk123', 'Tên sách', 'Mô tả');
    book.status = 'spine_ready';
    book.chapter_count = 1;
    book.page_count = 1;
    book.spine = {
      chapters: [
        {
          id: 'ch1',
          title: 'Chương 1',
          learning_objectives: ['Hiểu A'],
          summary: 'Tóm tắt',
          content_type: 'text',
          order: 0,
          page_ids: ['pg1'],
        },
      ],
      concept_graph: { nodes: [], edges: [] },
    };
    const saved = await storage.save(book);
    expect(saved.updated_at).toBeTruthy();

    const loaded = await storage.load('bk123');
    expect(loaded).not.toBeNull();
    expect(loaded!.title).toBe('Tên sách');
    expect(loaded!.spine.chapters[0].title).toBe('Chương 1');
    expect(loaded!.id).toBe('bk123');
  });

  it('load() returns null for an unknown id', async () => {
    expect(await storage.load('missing')).toBeNull();
  });

  it('list() returns previews sorted by updated_at desc', async () => {
    const a = await storage.save(emptyBook('a', 'Cũ', 'x'));
    await new Promise((r) => setTimeout(r, 5));
    const b = await storage.save(emptyBook('b', 'Mới', 'y'));
    void a;
    const list = await storage.list();
    expect(list.map((d) => d.id)).toEqual(['b', 'a']);
    expect(list[0].title).toBe('Mới');
    expect(list[0].status).toBe('draft');
  });

  it('list() is empty when root has no books', async () => {
    expect(await storage.list()).toEqual([]);
  });

  it('delete() removes a book (load returns null afterwards)', async () => {
    await storage.save(emptyBook('del', 'Xoá', 'z'));
    await storage.delete('del');
    expect(await storage.load('del')).toBeNull();
    expect(await storage.list()).toEqual([]);
  });

  it('delete() is a no-op for an unknown id', async () => {
    await expect(storage.delete('nope')).resolves.toBeUndefined();
  });

  it('emptyBook() produces a valid draft skeleton', async () => {
    const book: Book = emptyBook('sk', 'Skeleton', 'desc', 'vi');
    expect(book.status).toBe('draft');
    expect(book.chapter_count).toBe(0);
    expect(book.page_count).toBe(0);
    expect(book.spine.chapters).toEqual([]);
    expect(book.pages).toEqual([]);
    expect(book.created_at).toBeTruthy();
  });
});
