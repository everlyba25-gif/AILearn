/**
 * SoulMemoryStore — file-backed, per-soul isolated conversation memory.
 *
 * DESIGN / ISOLATION GUARANTEES
 * ---------------------------------
 * 1. NO SHARED GLOBAL STATE. There is no module-level cache holding
 *    conversation messages. Every `SoulMemoryStore` instance owns the absolute
 *    path to its own memory file (`<soulsDir>/<soulId>/memory.json`) and loads
 *    from / flushes to that file only. Soul A's store can never read or write
 *    Soul B's memory because the paths are distinct.
 *
 * 2. CONCURRENCY SAFETY. Concurrent `append` calls on the SAME soul are
 *    serialized through a per-instance promise chain ("mutex"). This prevents
 *    interleaved read-modify-write cycles from losing messages. Distinct souls
 *    use distinct files and distinct mutexes, so they never contend.
 *
 * 3. DETERMINISM FOR TESTS. Everything is plain JSON on disk; no DB required.
 */
import fs from 'node:fs';
import path from 'node:path';
import { getSoulsDir } from './soulFiles';
import type { MemoryMessage, SoulMemory } from './types';

export class SoulMemoryStore {
  /** Absolute path to this soul's private memory file. */
  private readonly filePath: string;
  /** The soul id this store is bound to (never shared). */
  public readonly soulId: string;
  /**
   * Per-instance promise chain that serializes all file mutations. Each soul
   * gets its own chain, so parallel souls never block each other and never
   * touch each other's data.
   */
  private writeChain: Promise<void> = Promise.resolve();

  constructor(soulId: string, memoryPath?: string) {
    this.soulId = soulId;
    const rel = memoryPath || `${soulId}/memory.json`;
    this.filePath = path.resolve(getSoulsDir(), rel);
    this.ensureFile();
  }

  /** Absolute memory file path (exposed for tests / debugging). */
  public get path(): string {
    return this.filePath;
  }

  private ensureFile(): void {
    if (!fs.existsSync(this.filePath)) {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      this.flushSync({ soulId: this.soulId, messages: [] });
    }
  }

  private flushSync(memory: SoulMemory): void {
    fs.writeFileSync(this.filePath, JSON.stringify(memory, null, 2), 'utf8');
  }

  /** Load this soul's full memory from its OWN file. */
  public load(): SoulMemory {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as SoulMemory;
      if (!parsed || !Array.isArray(parsed.messages)) {
        return { soulId: this.soulId, messages: [] };
      }
      return parsed;
    } catch {
      return { soulId: this.soulId, messages: [] };
    }
  }

  /** Synchronous read of just the message array. */
  public getMessages(): MemoryMessage[] {
    return this.load().messages;
  }

  /**
   * Append messages to this soul's memory. Serialized through the per-instance
   * write chain so concurrent appends never overwrite each other. Returns the
   * new total message count.
   */
  public append(messages: MemoryMessage[]): Promise<number> {
    const run = this.writeChain.then(async () => {
      const memory = this.load();
      const stamped = messages.map((m) => ({
        ...m,
        ts: m.ts ?? Date.now()
      }));
      memory.messages.push(...stamped);
      this.flushSync(memory);
      return memory.messages.length;
    });
    // Keep the chain alive, but swallow errors so one failure doesn't poison
    // all subsequent writes.
    this.writeChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  /** Overwrite this soul's entire memory (used by tests / reset). */
  public save(memory: SoulMemory): Promise<void> {
    const run = this.writeChain.then(async () => {
      this.flushSync({ ...memory, soulId: this.soulId });
    });
    this.writeChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  /** Empty this soul's memory (keeps the file). */
  public clear(): Promise<void> {
    return this.save({ soulId: this.soulId, messages: [] });
  }
}

/**
 * Factory: build a memory store for a given soul id. Reads the soul's
 * `memory_path` so the store points at the correct isolated file.
 */
import { getSoul } from './soulFiles';
export function createMemoryStore(soulId: string): SoulMemoryStore {
  const soul = getSoul(soulId);
  return new SoulMemoryStore(soulId, soul?.memory_path);
}
