import { describe, it, expect, beforeEach } from 'vitest';
import { bookStorage, type FsBackend } from './book.storage.service';
import { createBook, finalizeProposal, compileAndSavePage } from './book.engine';
import type { BookProposal } from './book.models';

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

const PROPOSAL_RAW = JSON.stringify({
  title: 'Sách Python',
  description: 'desc',
  knowledge_bases: ['kb1'],
  language: 'vi',
  chapters: [
    {
      title: 'Chương 1',
      learning_objectives: ['Hiểu biến'],
      summary: 'Tóm tắt chương',
      content_type: 'text',
      pages: [{ title: 'Biến', content_type: 'text' }, { title: 'Hàm', content_type: 'text' }],
    },
  ],
  concept_nodes: [{ id: 'n1', label: 'Biến' }],
  concept_edges: [],
});

describe('BookEngine (Task 5 integration)', () => {
  beforeEach(() => {
    (bookStorage as any).root = '/data/living-book';
    (bookStorage as any).fs = makeMemFs();
  });

  it('createBook() ideates, synthesizes spine, persists a spine_ready book', async () => {
    const llm = async () => PROPOSAL_RAW;
    const { book, proposal } = await createBook('Học Python', { storage: bookStorage, llm });
    expect(book.status).toBe('spine_ready');
    expect(book.chapter_count).toBe(1);
    expect(book.page_count).toBe(2);
    expect(book.spine.chapters[0].page_ids).toHaveLength(2);
    expect(proposal.title).toBe('Sách Python');
    const reloaded = await bookStorage.load(book.id);
    expect(reloaded).not.toBeNull();
  });

  it('finalizeProposal() and compileAndSavePage() produce a ready, persisted page', async () => {
    const llm = async () => PROPOSAL_RAW;
    const { book } = await createBook('Học Python', { storage: bookStorage, llm });
    const chapter = book.spine.chapters[0];
    const pageId = chapter.page_ids[0];
    const page = await compileAndSavePage(book.id, chapter.id, pageId, {
      storage: bookStorage,
      llm: async () => 'Nội dung trang về biến.',
    });
    expect(page).not.toBeNull();
    expect(page!.status).toBe('ready');
    const reloaded = await bookStorage.load(book.id);
    expect(reloaded!.pages.find((p) => p.id === pageId)).toBeTruthy();
  });

  it('compileAndSavePage() returns null for unknown book id', async () => {
    const page = await compileAndSavePage('missing', 'ch', 'p', { llm: async () => '' });
    expect(page).toBeNull();
  });
});
