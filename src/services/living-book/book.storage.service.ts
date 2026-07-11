/**
 * Living Book — File-based Storage Service (Task 1)
 *
 * Each book lives in its own directory under `data/living-book/<id>/` with a
 * `manifest.json` holding the full Book tree (spine + pages + blocks).
 *
 * Writes are atomic: a temp file is fully written, fsync'd, then renamed over
 * the target so a crash mid-write never leaves a half-written manifest.
 *
 * The fs backend is injected (FsBackend) so tests use an in-memory fs (and the
 * rest of the engine stays deterministic without touching real disk).
 */

import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { Book } from './book.models';

/** fs-like backend (subset used by the storage service). */
export interface FsBackend {
  mkdir(dir: string, opts: { recursive: boolean }): Promise<void>;
  writeFile(file: string, data: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  readFile(file: string, encoding: BufferEncoding): Promise<string>;
  readdir(dir: string): Promise<string[]>;
  unlink(file: string): Promise<void>;
  rmdir?(dir: string): Promise<void>;
  /** Best-effort flush of a file's bytes to disk. Optional for in-memory backends. */
  fsyncFile?(file: string): Promise<void>;
}

const DEFAULT_ROOT = path.join(process.cwd(), 'data', 'living-book');

function nowIso(): string {
  return new Date().toISOString();
}

export class BookStorage {
  private readonly root: string;
  private readonly fs: FsBackend;

  constructor(root: string = DEFAULT_ROOT, fsBackend: FsBackend = fs as unknown as FsBackend) {
    this.root = root;
    this.fs = fsBackend;
  }

  private bookDir(id: string): string {
    return path.join(this.root, id);
  }

  private manifestPath(id: string): string {
    return path.join(this.bookDir(id), 'manifest.json');
  }

  /** Persist a book atomically. Returns the same book reference. */
  async save(book: Book): Promise<Book> {
    const next: Book = { ...book, updated_at: nowIso() };
    await this.writeManifestAtomic(next);
    return next;
  }

  /** Load a book by id, or null if missing/corrupt. */
  async load(id: string): Promise<Book | null> {
    try {
      const raw = await this.fs.readFile(this.manifestPath(id), 'utf8');
      const book = JSON.parse(raw) as Book;
      if (!book || typeof book.id !== 'string') return null;
      return book;
    } catch {
      return null;
    }
  }

  /** Delete a book directory entirely. No-op if missing. */
  async delete(id: string): Promise<void> {
    try {
      const dir = this.bookDir(id);
      const files = await this.fs.readdir(dir);
      await Promise.all(files.map((f) => this.fs.unlink(path.join(dir, f))));
      if (this.fs.rmdir) await this.fs.rmdir(dir);
    } catch {
      // directory may not exist — safe to ignore
    }
  }

  /** List all books as light previews (no spine/pages), newest updated_at first. */
  async list(): Promise<Array<Pick<Book, 'id' | 'title' | 'description' | 'status' | 'updated_at'>>> {
    let ids: string[] = [];
    try {
      ids = await this.fs.readdir(this.root);
    } catch {
      return [];
    }
    const previews = await Promise.all(
      ids.map(async (id) => {
        const book = await this.load(id);
        if (!book) return null;
        return {
          id: book.id,
          title: book.title,
          description: book.description,
          status: book.status,
          updated_at: book.updated_at,
        };
      }),
    );
    return previews
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }

  /** Atomic write: temp file -> flush -> rename over target. */
  private async writeManifestAtomic(book: Book): Promise<void> {
    const dir = this.bookDir(book.id);
    await this.fs.mkdir(dir, { recursive: true });
    const target = this.manifestPath(book.id);
    const tmp = `${target}.${process.pid}.tmp`;
    await this.fs.writeFile(tmp, JSON.stringify(book, null, 2));
    if (this.fs.fsyncFile) await this.fs.fsyncFile(tmp).catch(() => {});
    await this.fs.rename(tmp, target);
  }
}

export const bookStorage = new BookStorage();

/** Build a fresh empty Book shell (used by the IdeationAgent flow). */
export function emptyBook(id: string, title: string, description: string, language = 'vi'): Book {
  const ts = nowIso();
  return {
    id,
    title,
    description,
    status: 'draft',
    chapter_count: 0,
    page_count: 0,
    knowledge_bases: [],
    language,
    spine: { chapters: [], concept_graph: { nodes: [], edges: [] } },
    pages: [],
    created_at: ts,
    updated_at: ts,
  };
}

export { randomUUID };
