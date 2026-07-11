import { describe, it, expect, beforeEach } from 'vitest';
import {
  CoWriterStorage,
  type FsBackend,
  type CoWriterDoc,
  type CoWriterOp,
} from './co-writer-storage.service';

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
      // direct files
      for (const f of files.keys()) {
        if (f.startsWith(prefix)) {
          const rest = f.slice(prefix.length);
          const name = rest.split('/')[0];
          if (name) names.add(name);
        }
      }
      // subdirectories
      for (const d of dirs) {
        if (d.startsWith(prefix) && d !== dir) {
          const rest = d.slice(prefix.length);
          const name = rest.split('/')[0];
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

describe('CoWriterStorage (Task 1)', () => {
  let storage: CoWriterStorage;

  beforeEach(() => {
    storage = new CoWriterStorage('/data/co-writer', makeMemFs());
  });

  it('create() returns a doc with a 12-hex id and timestamps', async () => {
    const doc = await storage.create('# Hello\n\nWorld');
    expect(doc.id).toMatch(/^[0-9a-f]{12}$/);
    expect(doc.title).toBe('Hello');
    expect(doc.content).toBe('# Hello\n\nWorld');
    expect(doc.created_at).toBeTruthy();
    expect(doc.updated_at).toBeTruthy();
  });

  it('create() falls back to "Untitled draft" when no heading', async () => {
    const doc = await storage.create('just some text');
    expect(doc.title).toBe('Untitled draft');
  });

  it('create() honors an explicit title override', async () => {
    const doc = await storage.create('# Heading', 'My Title');
    expect(doc.title).toBe('My Title');
  });

  it('load() round-trips a created document', async () => {
    const created = await storage.create('# Title\n\nbody');
    const loaded = await storage.load(created.id);
    expect(loaded).not.toBeNull();
    expect(loaded!.content).toBe('# Title\n\nbody');
    expect(loaded!.id).toBe(created.id);
  });

  it('load() returns null for an unknown id', async () => {
    expect(await storage.load('deadbeef1234')).toBeNull();
  });

  it('update() changes content and bumps updated_at', async () => {
    const created = await storage.create('# A\n\none');
    const before = created.updated_at;
    await new Promise((r) => setTimeout(r, 5));
    const updated = await storage.update(created.id, '# A\n\ntwo');
    expect(updated.content).toBe('# A\n\ntwo');
    expect(updated.updated_at >= before).toBe(true);
    expect(await storage.load(created.id)).toEqual(updated);
  });

  it('update() throws for an unknown id', async () => {
    await expect(storage.update('nope12345678', 'x')).rejects.toThrow();
  });

  it('list() returns previews sorted by updated_at desc', async () => {
    const a = await storage.create('# Old\n\nfirst');
    await new Promise((r) => setTimeout(r, 5));
    const b = await storage.create('# New\n\nsecond');
    const list = await storage.list();
    expect(list.map((d) => d.id)).toEqual([b.id, a.id]);
    expect(list[0].title).toBe('New');
    expect(list[0].preview).toContain('second');
    expect(list[0].preview.length).toBeLessThanOrEqual(160);
  });

  it('list() is empty when root has no documents', async () => {
    expect(await storage.list()).toEqual([]);
  });

  it('delete() removes a document (load returns null afterwards)', async () => {
    const doc = await storage.create('# Del\n\nbye');
    await storage.delete(doc.id);
    expect(await storage.load(doc.id)).toBeNull();
    expect(await storage.list()).toEqual([]);
  });

  it('delete() is a no-op for an unknown id', async () => {
    await expect(storage.delete('missing0001')).resolves.toBeUndefined();
  });

  it('manifest shape matches { id, title, content, created_at, updated_at }', async () => {
    const doc: CoWriterDoc = await storage.create('# X');
    expect(Object.keys(doc).sort()).toEqual(
      ['content', 'created_at', 'id', 'title', 'updated_at'].sort(),
    );
  });
});

describe('CoWriterStorage.history (item #4)', () => {
  let storage: CoWriterStorage;

  beforeEach(() => {
    storage = new CoWriterStorage('/data/co-writer', makeMemFs());
  });

  const op = (over: Partial<CoWriterOp> = {}): CoWriterOp => ({
    operation_id: 'op1',
    doc_id: null,
    action: 'rewrite',
    source: null,
    instruction: null,
    original: 'orig',
    edited: 'edited',
    created_at: '2026-01-01T00:00:00.000Z',
    ...over,
  });

  it('history() is empty before any operation', async () => {
    expect(await storage.history()).toEqual([]);
  });

  it('recordOperation() then history() returns the op newest-first', async () => {
    await storage.recordOperation(op({ operation_id: 'a', created_at: '2026-01-01T00:00:00.000Z' }));
    await storage.recordOperation(op({ operation_id: 'b', created_at: '2026-02-01T00:00:00.000Z' }));
    const ops = await storage.history();
    expect(ops.map((o) => o.operation_id)).toEqual(['b', 'a']);
  });

  it('history(docId) filters by document', async () => {
    await storage.recordOperation(op({ operation_id: 'a', doc_id: 'doc1' }));
    await storage.recordOperation(op({ operation_id: 'b', doc_id: 'doc2' }));
    const ops = await storage.history('doc1');
    expect(ops.map((o) => o.operation_id)).toEqual(['a']);
  });

  it('recordOperation() is fail-soft on a throwing backend', async () => {
    const boom = {
      ...makeMemFs(),
      writeFile: async () => {
        throw new Error('disk full');
      },
    };
    const fragile = new CoWriterStorage('/data/co-writer', boom);
    // Should not throw; history stays empty.
    await expect(fragile.recordOperation(op())).resolves.toBeUndefined();
    expect(await fragile.history()).toEqual([]);
  });
});
