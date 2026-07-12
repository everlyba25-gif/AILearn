import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { Book, BookInputs, Spine, ExplorationReport, Progress, Page, BookStatus } from '../types/book.types';

const DATA_ROOT = path.join(process.cwd(), 'data', 'books');

export class BookStorageService {
  private readonly root: string;

  constructor(root: string = DATA_ROOT) {
    this.root = root;
  }

  private bookDir(bookId: string): string {
    return path.join(this.root, bookId);
  }

  private manifestPath(bookId: string): string {
    return path.join(this.bookDir(bookId), 'manifest.json');
  }

  private inputsPath(bookId: string): string {
    return path.join(this.bookDir(bookId), 'inputs.json');
  }

  private spinePath(bookId: string): string {
    return path.join(this.bookDir(bookId), 'spine.json');
  }

  private explorationPath(bookId: string): string {
    return path.join(this.bookDir(bookId), 'exploration.json');
  }

  private progressPath(bookId: string): string {
    return path.join(this.bookDir(bookId), 'progress.json');
  }

  private pagesDir(bookId: string): string {
    return path.join(this.bookDir(bookId), 'pages');
  }

  private pagePath(bookId: string, pageId: string): string {
    return path.join(this.pagesDir(bookId), `${pageId}.json`);
  }

  private async writeJsonAtomic(filePath: string, data: any): Promise<void> {
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmp, filePath);
  }

  private async readJson<T>(filePath: string): Promise<T | null> {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  // --- Book Manifest CRUD ---

  async createBook(title: string, description: string, kbs: string[] = [], lang = 'vi'): Promise<Book> {
    const id = 'bk_' + randomUUID().replace(/-/g, '').slice(0, 10);
    const ts = Date.now();
    const book: Book = {
      id,
      title,
      description,
      status: BookStatus.DRAFT,
      knowledge_bases: kbs,
      language: lang,
      page_count: 0,
      chapter_count: 0,
      created_at: ts,
      updated_at: ts,
    };
    await this.saveBook(book);
    return book;
  }

  async saveBook(book: Book): Promise<void> {
    book.updated_at = Date.now();
    await this.writeJsonAtomic(this.manifestPath(book.id), book);
  }

  async loadBook(bookId: string): Promise<Book | null> {
    return this.readJson<Book>(this.manifestPath(bookId));
  }

  async listBooks(): Promise<Book[]> {
    try {
      const ids = await fs.readdir(this.root);
      const books = await Promise.all(
        ids.map(async (id) => {
          return this.loadBook(id);
        })
      );
      return books
        .filter((b): b is Book => b !== null)
        .sort((a, b) => b.updated_at - a.updated_at);
    } catch {
      return [];
    }
  }

  async deleteBook(bookId: string): Promise<void> {
    try {
      const dir = this.bookDir(bookId);
      await fs.rm(dir, { recursive: true, force: true });
    } catch {
      // ignore missing directories
    }
  }

  // --- Book Inputs ---

  async saveInputs(bookId: string, inputs: BookInputs): Promise<void> {
    await this.writeJsonAtomic(this.inputsPath(bookId), inputs);
  }

  async loadInputs(bookId: string): Promise<BookInputs | null> {
    return this.readJson<BookInputs>(this.inputsPath(bookId));
  }

  // --- Spine ---

  async saveSpine(spine: Spine): Promise<void> {
    await this.writeJsonAtomic(this.spinePath(spine.book_id), spine);
  }

  async loadSpine(bookId: string): Promise<Spine | null> {
    return this.readJson<Spine>(this.spinePath(bookId));
  }

  // --- Exploration Report ---

  async saveExploration(bookId: string, report: ExplorationReport): Promise<void> {
    await this.writeJsonAtomic(this.explorationPath(bookId), report);
  }

  async loadExploration(bookId: string): Promise<ExplorationReport | null> {
    return this.readJson<ExplorationReport>(this.explorationPath(bookId));
  }

  // --- Progress ---

  async saveProgress(progress: Progress): Promise<void> {
    progress.updated_at = Date.now();
    await this.writeJsonAtomic(this.progressPath(progress.book_id), progress);
  }

  async loadProgress(bookId: string): Promise<Progress | null> {
    return this.readJson<Progress>(this.progressPath(bookId));
  }

  // --- Pages ---

  async savePage(page: Page): Promise<void> {
    page.updated_at = Date.now();
    await this.writeJsonAtomic(this.pagePath(page.book_id, page.id), page);
  }

  async loadPage(bookId: string, pageId: string): Promise<Page | null> {
    return this.readJson<Page>(this.pagePath(bookId, pageId));
  }

  async listPages(bookId: string): Promise<Page[]> {
    try {
      const dir = this.pagesDir(bookId);
      const files = await fs.readdir(dir);
      const pages = await Promise.all(
        files
          .filter((f) => f.endsWith('.json'))
          .map(async (file) => {
            const pageId = file.replace('.json', '');
            return this.loadPage(bookId, pageId);
          })
      );
      return pages
        .filter((p): p is Page => p !== null)
        .sort((a, b) => a.order - b.order);
    } catch {
      return [];
    }
  }
}

export const bookStorage = new BookStorageService();
