/**
 * Soul Files module — reads/writes tutor personality config files.
 *
 * Souls are stored as separate MARKDOWN files under the souls directory:
 *   `<soulsDir>/<id>.md`
 * Each file uses a YAML frontmatter block (id, name, system_prompt, memory_path,
 * plus optional avatar/description) followed by a Markdown body. Storing them as
 * `.md` lets users comfortably edit personalities (e.g. with a Markdown editor);
 * the structured fields live in the frontmatter so the app can still machine-read
 * them. No soul shares state with another; the `memory_path` is unique per soul.
 *
 * The souls directory is overridable (see `setSoulsDir`) so tests can run in an
 * isolated temp directory without touching the real `./souls` data.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SOULS_DIR, DEFAULT_SOUL_SEEDS } from './constants';
import { parseFrontmatter, serializeFrontmatter } from './frontmatter';
import type { SoulConfig, SoulCreateInput } from './types';

let soulsDir = DEFAULT_SOULS_DIR;

/** Override the souls directory (primarily used by tests for isolation). */
export function setSoulsDir(dir: string): void {
  soulsDir = path.resolve(dir);
}

/** The currently configured souls directory. */
export function getSoulsDir(): string {
  return soulsDir;
}

function soulFilePath(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(soulsDir, `${safeId}.md`);
}

/** Ensure the souls directory exists on disk. */
export function ensureSoulsDir(): void {
  if (!fs.existsSync(soulsDir)) {
    fs.mkdirSync(soulsDir, { recursive: true });
  }
}

/** Convert a raw markdown document into a SoulConfig (frontmatter -> fields). */
function mdToSoul(raw: string, fallbackId: string): SoulConfig {
  const { data, body } = parseFrontmatter(raw);
  const id = typeof data.id === 'string' && data.id ? data.id : fallbackId;
  return {
    id,
    name: typeof data.name === 'string' ? data.name : id,
    system_prompt:
      typeof data.system_prompt === 'string' ? data.system_prompt : '',
    memory_path:
      typeof data.memory_path === 'string' && data.memory_path
        ? data.memory_path
        : `${id}/memory.json`,
    ...(typeof data.avatar === 'string' ? { avatar: data.avatar } : {}),
    ...(typeof data.description === 'string' ? { description: data.description } : {}),
    ...(body ? { body } : {})
  };
}

/** Serialize a SoulConfig to a Markdown document (frontmatter + body). */
function soulToMd(soul: SoulConfig): string {
  const data: Record<string, unknown> = {
    id: soul.id,
    name: soul.name,
    system_prompt: soul.system_prompt,
    memory_path: soul.memory_path
  };
  if (soul.avatar !== undefined) data.avatar = soul.avatar;
  if (soul.description !== undefined) data.description = soul.description;
  return serializeFrontmatter(data, soul.body || '');
}

/**
 * Auto-seed the default souls (socratic, visualizer, motivator) if their files
 * are missing. Existing files are never overwritten, so user edits persist.
 */
export function ensureSeeded(): SoulConfig[] {
  ensureSoulsDir();
  for (const seed of DEFAULT_SOUL_SEEDS) {
    const fp = soulFilePath(seed.id);
    const memFull = path.resolve(soulsDir, seed.memory_path);
    // Always make sure the isolated memory file exists for the default souls.
    fs.mkdirSync(path.dirname(memFull), { recursive: true });
    if (!fs.existsSync(memFull)) {
      fs.writeFileSync(
        memFull,
        JSON.stringify({ soulId: seed.id, messages: [] }, null, 2),
        'utf8'
      );
    }
    if (!fs.existsSync(fp)) {
      fs.writeFileSync(fp, soulToMd(seed), 'utf8');
    }
  }
  return listSouls();
}

/** List all souls currently present on disk. */
export function listSouls(): SoulConfig[] {
  ensureSoulsDir();
  const files = fs
    .readdirSync(soulsDir)
    .filter((f: string) => f.toLowerCase().endsWith('.md'));
  const souls: SoulConfig[] = [];
  for (const f of files) {
    try {
      const fp = path.join(soulsDir, f);
      const raw = fs.readFileSync(fp, 'utf8');
      const parsed = mdToSoul(raw, f.replace(/\.md$/i, ''));
      if (parsed && typeof parsed.id === 'string' && typeof parsed.system_prompt === 'string') {
        // Attach the raw markdown document so editors can preload it.
        parsed.markdown = raw;
        souls.push(parsed);
      }
    } catch {
      // Skip unreadable / malformed files rather than crashing the whole list.
    }
  }
  return souls.sort((a, b) => a.id.localeCompare(b.id));
}

/** Get a single soul by id, or `undefined` if missing. */
export function getSoul(id: string): SoulConfig | undefined {
  const fp = soulFilePath(id);
  if (!fs.existsSync(fp)) return undefined;
  try {
    return mdToSoul(fs.readFileSync(fp, 'utf8'), id);
  } catch {
    return undefined;
  }
}

/** Read the raw markdown document (frontmatter + body) for a soul, if present. */
export function getSoulMarkdown(id: string): string | undefined {
  const fp = soulFilePath(id);
  if (!fs.existsSync(fp)) return undefined;
  try {
    return fs.readFileSync(fp, 'utf8');
  } catch {
    return undefined;
  }
}

/**
 * Create a new soul file. Returns the created config. Throws if a soul with the
 * same id already exists (use `updateSoul` to overwrite).
 */
export function createSoul(input: SoulCreateInput): SoulConfig {
  const id = input.id.trim();
  if (!id) throw new Error('Soul id is required');
  if (getSoul(id)) {
    throw new Error(`Soul with id "${id}" already exists`);
  }
  const memoryPath = input.memory_path || `${id}/memory.json`;
  const soul: SoulConfig = {
    id,
    name: input.name.trim(),
    system_prompt: input.system_prompt,
    memory_path: memoryPath,
    ...(input.avatar !== undefined ? { avatar: input.avatar } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.body !== undefined ? { body: input.body } : {})
  };

  const fp = soulFilePath(id);
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  // Ensure the memory file location exists.
  const memFull = path.resolve(soulsDir, memoryPath);
  fs.mkdirSync(path.dirname(memFull), { recursive: true });
  if (!fs.existsSync(memFull)) {
    fs.writeFileSync(
      memFull,
      JSON.stringify({ soulId: id, messages: [] } as { soulId: string; messages: [] }, null, 2),
      'utf8'
    );
  }
  // If the caller supplied a raw markdown document, persist it verbatim
  // (preserving any extra frontmatter fields); otherwise serialize the config.
  const content = input.markdown && input.markdown.trim() ? input.markdown : soulToMd(soul);
  fs.writeFileSync(fp, content, 'utf8');
  return getSoul(id) ?? soul;
}

/**
 * Update mutable fields of an existing soul (name/description/avatar/
 * system_prompt/memory_path/body). The `id` is immutable. If `markdown` is
 * provided, it is written verbatim (allowing the user to edit the raw file).
 */
export function updateSoul(
  id: string,
  patch: Partial<Omit<SoulConfig, 'id'>>
): SoulConfig {
  const existing = getSoul(id);
  if (!existing) throw new Error(`Soul "${id}" not found`);
  const updated: SoulConfig = { ...existing, ...patch, id };

  // Preserve any existing body when only fields were patched.
  if (updated.body === undefined && existing.body) {
    updated.body = existing.body;
  }

  const fp = soulFilePath(id);
  fs.writeFileSync(fp, soulToMd(updated), 'utf8');
  return updated;
}

/** Delete a soul's config file (and its isolated memory file, if present). */
export function deleteSoul(id: string): boolean {
  const fp = soulFilePath(id);
  if (!fs.existsSync(fp)) return false;
  const soul = getSoul(id);
  if (soul?.memory_path) {
    const memFull = path.resolve(soulsDir, soul.memory_path);
    if (fs.existsSync(memFull)) fs.rmSync(memFull, { force: true });
    // Clean up the now-empty soul memory directory if it has no other files.
    try {
      const memDir = path.dirname(memFull);
      if (fs.existsSync(memDir) && fs.readdirSync(memDir).length === 0) {
        fs.rmdirSync(memDir);
      }
    } catch {
      /* best effort */
    }
  }
  fs.rmSync(fp, { force: true });
  return true;
}

/**
 * Resolve a soul by id, falling back to the first seeded/default soul when the
 * id is missing or unknown. Mirrors the previous `SOUL_TEMPLATES.find(...) ||
 * SOUL_TEMPLATES[0]` behavior.
 */
export function resolveSoul(id?: string | null): SoulConfig {
  ensureSeeded();
  if (id) {
    const found = getSoul(id);
    if (found) return found;
  }
  const all = listSouls();
  if (all.length === 0) throw new Error('No souls available');
  return all[0];
}
