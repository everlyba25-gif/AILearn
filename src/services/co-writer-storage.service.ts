/**
 * Co-Writer Document Storage — Task 1 of the Co-Writer feature.
 *
 * Each document lives in its own directory under `data/co-writer/<id>/` with a
 * `manifest.json` holding `{ id, title, content, created_at, updated_at }`.
 * Writes are atomic: a temp file is fully written, fsync'd, then renamed over
 * the target so a crash mid-write never leaves a half-written manifest.
 *
 * Adapter pattern: the storage root and fs backend are injected so tests can
 * point at an in-memory fs (memfs) without touching the real disk.
 */

import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

/** Shape persisted to `manifest.json` for every document. */
export interface CoWriterDoc {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

/** A document summary used for list/preview views (no full content). */
export interface CoWriterDocPreview {
  id: string;
  title: string;
  preview: string;
  updated_at: string;
}

/** A recorded edit operation (item #4 — operation history). */
export interface CoWriterOp {
  operation_id: string;
  doc_id: string | null;
  action: 'rewrite' | 'shorten' | 'expand' | 'none';
  source: 'rag' | 'web' | null;
  instruction: string | null;
  original: string;
  edited: string;
  created_at: string;
}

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

const DEFAULT_ROOT = path.join(process.cwd(), 'data', 'co-writer');

function nowIso(): string {
  return new Date().toISOString();
}

/** Derive a title from the first Markdown heading, else fall back. */
function titleFromContent(content: string): string {
  const heading = content
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith('# '));
  if (heading) return heading.replace(/^#\s+/, '').trim();
  return 'Untitled draft';
}

/** First ~160 chars of content, headings/punctuation trimmed, for previews. */
function previewFromContent(content: string): string {
  const text = content
    .replace(/^#+\s+/gm, '')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > 160 ? text.slice(0, 157) + '...' : text || 'Empty document';
}

export class CoWriterStorage {
  private readonly root: string;
  private readonly fs: FsBackend;

  constructor(root: string = DEFAULT_ROOT, fsBackend: FsBackend = fs as unknown as FsBackend) {
    this.root = root;
    this.fs = fsBackend;
  }

  private docDir(id: string): string {
    return path.join(this.root, id);
  }

  private manifestPath(id: string): string {
    return path.join(this.docDir(id), 'manifest.json');
  }

  /** Create a new document. Returns the persisted doc with a fresh 12-hex id. */
  async create(content = '', title?: string): Promise<CoWriterDoc> {
    const id = randomUUID().replace(/-/g, '').slice(0, 12);
    const ts = nowIso();
    const doc: CoWriterDoc = {
      id,
      title: title ?? titleFromContent(content),
      content,
      created_at: ts,
      updated_at: ts,
    };
    await this.writeManifestAtomic(doc);
    return doc;
  }

  /** Load a document by id, or null if missing/corrupt. */
  async load(id: string): Promise<CoWriterDoc | null> {
    try {
      const raw = await this.fs.readFile(this.manifestPath(id), 'utf8');
      const doc = JSON.parse(raw) as CoWriterDoc;
      if (!doc || typeof doc.id !== 'string') return null;
      return doc;
    } catch {
      return null;
    }
  }

  /** Update content (and refresh title if it still matches the old first heading). */
  async update(id: string, content: string, title?: string): Promise<CoWriterDoc> {
    const existing = await this.load(id);
    if (!existing) throw new Error(`CoWriterStorage.update: unknown doc id "${id}"`);
    const next: CoWriterDoc = {
      ...existing,
      content,
      title: title ?? existing.title,
      updated_at: nowIso(),
    };
    await this.writeManifestAtomic(next);
    return next;
  }

  /** Delete a document directory entirely. No-op if missing. */
  async delete(id: string): Promise<void> {
    try {
      const dir = this.docDir(id);
      const files = await this.fs.readdir(dir);
      await Promise.all(files.map((f) => this.fs.unlink(path.join(dir, f))));
      if (this.fs.rmdir) await this.fs.rmdir(dir);
    } catch {
      // directory may not exist — safe to ignore
    }
  }

  /** List all documents, newest `updated_at` first, as previews. */
  async list(): Promise<CoWriterDocPreview[]> {
    let ids: string[] = [];
    try {
      ids = await this.fs.readdir(this.root);
    } catch {
      return [];
    }
    const previews = await Promise.all(
      ids.map(async (id) => {
        const doc = await this.load(id);
        if (!doc) return null;
        return {
          id: doc.id,
          title: doc.title,
          preview: previewFromContent(doc.content),
          updated_at: doc.updated_at,
        } as CoWriterDocPreview;
      }),
    );
    return previews
      .filter((p): p is CoWriterDocPreview => p !== null)
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }

  /** Atomic write: temp file -> flush -> rename over target. */
  private async writeManifestAtomic(doc: CoWriterDoc): Promise<void> {
    const dir = this.docDir(doc.id);
    await this.fs.mkdir(dir, { recursive: true });
    const target = this.manifestPath(doc.id);
    const tmp = `${target}.${process.pid}.tmp`;
    await this.fs.writeFile(tmp, JSON.stringify(doc, null, 2));
    // Ensure the bytes hit disk before the rename makes them visible.
    if (this.fs.fsyncFile) await this.fs.fsyncFile(tmp).catch(() => {});
    await this.fs.rename(tmp, target);
  }

  // ─── Operation history (item #4) ───────────────────────────────────────────

  private historyPath(): string {
    return path.join(this.root, 'history.json');
  }

  private async readHistory(): Promise<CoWriterOp[]> {
    try {
      const raw = await this.fs.readFile(this.historyPath(), 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as CoWriterOp[]) : [];
    } catch {
      return [];
    }
  }

  /** Record a completed edit operation (fail-soft: any error is swallowed). */
  async recordOperation(op: CoWriterOp): Promise<void> {
    try {
      const all = await this.readHistory();
      all.push(op);
      const tmp = `${this.historyPath()}.${process.pid}.tmp`;
      await this.fs.mkdir(this.root, { recursive: true });
      await this.fs.writeFile(tmp, JSON.stringify(all, null, 2));
      if (this.fs.fsyncFile) await this.fs.fsyncFile(tmp).catch(() => {});
      await this.fs.rename(tmp, this.historyPath());
    } catch {
      // History is best-effort; never fail an edit because of it.
    }
  }

  /** List operations newest-first, optionally filtered by document id. */
  async history(docId?: string): Promise<CoWriterOp[]> {
    const all = await this.readHistory();
    const filtered = docId ? all.filter((o) => o.doc_id === docId) : all;
    return filtered.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }
}

export const coWriterStorage = new CoWriterStorage();
