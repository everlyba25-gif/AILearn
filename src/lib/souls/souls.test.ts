import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  setSoulsDir,
  getSoulsDir,
  ensureSeeded,
  listSouls,
  getSoul,
  getSoulMarkdown,
  createSoul,
  deleteSoul,
  resolveSoul
} from './soulFiles';
import { SoulMemoryStore } from './memoryStore';
import { SoulRuntime } from './runtime';
import { parseFrontmatter, serializeFrontmatter } from './frontmatter';
import type { MemoryMessage } from './types';

const TEST_DIR = path.join(os.tmpdir(), `tutor-souls-test-${Date.now()}-${Math.floor(Math.random() * 1e9)}`);

beforeAll(() => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
  setSoulsDir(TEST_DIR);
});

afterAll(() => {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

describe('Soul Files module', () => {
  it('auto-seeds the 3 default souls with required fields', () => {
    const souls = ensureSeeded();
    expect(souls.length).toBe(4);
    const ids = souls.map((s) => s.id).sort();
    expect(ids).toEqual(['deepthink', 'motivator', 'socratic', 'visualizer']);
    for (const s of souls) {
      expect(typeof s.id).toBe('string');
      expect(typeof s.name).toBe('string');
      expect(typeof s.system_prompt).toBe('string');
      expect(typeof s.memory_path).toBe('string');
      expect(s.memory_path.length).toBeGreaterThan(0);
    }
  });

  it('seeding is idempotent (does not duplicate)', () => {
    ensureSeeded();
    expect(listSouls().length).toBe(4);
  });

  it('creating a new soul file makes it appear in the loaded list', () => {
    const before = listSouls().length;
    const created = createSoul({
      id: 'tester',
      name: 'Người Kiểm thử',
      system_prompt: 'Bạn là gia sư kiểm thử.',
      avatar: '🛠️',
      description: 'Dùng cho test.'
    });
    expect(created.id).toBe('tester');
    const after = listSouls();
    expect(after.length).toBe(before + 1);
    expect(after.some((s) => s.id === 'tester')).toBe(true);
    // File actually exists on disk (now stored as .md).
    expect(fs.existsSync(path.join(getSoulsDir(), 'tester.md'))).toBe(true);
  });

  it('getSoul returns the right soul and resolveSoul falls back to first', () => {
    expect(getSoul('deepthink')?.name).toBe('Gia sư Chuyên sâu');
    expect(resolveSoul('deepthink').id).toBe('deepthink');
    // Unknown id falls back to first seeded soul.
    expect(resolveSoul('does-not-exist').id).toBe('deepthink');
    // null id also falls back to first seeded soul.
    expect(resolveSoul(null).id).toBe('deepthink');
  });

  it('deleting a soul removes its config and its isolated memory file', () => {
    createSoul({ id: 'temp', name: 'Tạm', system_prompt: 'x' });
    const memPath = path.join(getSoulsDir(), 'temp', 'memory.json');
    expect(fs.existsSync(memPath)).toBe(true);
    const ok = deleteSoul('temp');
    expect(ok).toBe(true);
    expect(getSoul('temp')).toBeUndefined();
    expect(fs.existsSync(memPath)).toBe(false);
  });

  it('duplicate create throws', () => {
    expect(() =>
      createSoul({ id: 'deepthink', name: 'dup', system_prompt: 'x' })
    ).toThrow();
  });
});

describe('Frontmatter parsing/serialization (.md souls)', () => {
  it('parses a markdown soul document into fields + body', () => {
    const md = `---
id: my-soul
name: Gia sư của tôi
system_prompt: Bạn là gia sư.
memory_path: my-soul/memory.json
avatar: 🧠
description: Một gia sư test
---

# Gia sư của tôi

Nội dung mô tả bằng Markdown.`;
    const { data, body } = parseFrontmatter(md);
    expect(data.id).toBe('my-soul');
    expect(data.name).toBe('Gia sư của tôi');
    expect(data.system_prompt).toBe('Bạn là gia sư.');
    expect(data.avatar).toBe('🧠');
    expect(body).toContain('Nội dung mô tả bằng Markdown');
  });

  it('round-trips through serialize -> parse without losing fields', () => {
    const data = {
      id: 'round',
      name: 'Round Trip',
      system_prompt: 'Prompt với dấu : và "trích dẫn"',
      memory_path: 'round/memory.json',
      avatar: '⚡'
    };
    const md = serializeFrontmatter(data, '# Tiêu đề\n\nNội dung.');
    const parsed = parseFrontmatter(md);
    expect(parsed.data.id).toBe('round');
    expect(parsed.data.system_prompt).toBe('Prompt với dấu : và "trích dẫn"');
    expect(parsed.data.avatar).toBe('⚡');
    expect(parsed.body).toContain('Nội dung.');
  });

  it('seeded souls are stored as .md and expose raw markdown', () => {
    ensureSeeded();
    for (const id of ['deepthink', 'socratic', 'visualizer', 'motivator']) {
      expect(fs.existsSync(path.join(getSoulsDir(), `${id}.md`))).toBe(true);
      const raw = getSoulMarkdown(id);
      expect(raw).toBeDefined();
      expect(raw!.startsWith('---')).toBe(true);
    }
  });

  it('createSoul with raw markdown persists the document verbatim', () => {
    const md = `---
id: md-soul
name: Markdown Soul
system_prompt: Từ markdown
memory_path: md-soul/memory.json
---

# Markdown Soul
Nội dung riêng.`;
    createSoul({ id: 'md-soul', name: 'Markdown Soul', system_prompt: 'Từ markdown', markdown: md });
    const raw = getSoulMarkdown('md-soul');
    expect(raw).toContain('# Markdown Soul');
    expect(raw).toContain('Nội dung riêng.');
    expect(getSoul('md-soul')?.system_prompt).toBe('Từ markdown');
  });
});

describe('Memory isolation (SoulMemoryStore)', () => {
  it('two stores with different ids never share state', async () => {
    const a = new SoulMemoryStore('soulA', 'soulA/memory.json');
    const b = new SoulMemoryStore('soulB', 'soulB/memory.json');

    await a.append([{ role: 'user', content: 'SECRET-A' }]);
    await b.append([{ role: 'user', content: 'SECRET-B' }]);

    const memA = a.getMessages();
    const memB = b.getMessages();

    expect(memA).toHaveLength(1);
    expect(memB).toHaveLength(1);
    expect(memA[0].content).toBe('SECRET-A');
    expect(memB[0].content).toBe('SECRET-B');
    // No leakage in either direction.
    expect(memA.some((m) => m.content.includes('SECRET-B'))).toBe(false);
    expect(memB.some((m) => m.content.includes('SECRET-A'))).toBe(false);
  });

  it('paths are distinct per soul', () => {
    const a = new SoulMemoryStore('soulA', 'soulA/memory.json');
    const b = new SoulMemoryStore('soulB', 'soulB/memory.json');
    expect(a.path).not.toBe(b.path);
    expect(a.path).toContain('soulA');
    expect(b.path).toContain('soulB');
  });
});

describe('Concurrency (SoulRuntime)', () => {
  it('runs 5 souls in parallel; each keeps ONLY its own messages; totals intact', async () => {
    const N = 5;
    const specs = Array.from({ length: N }, (_, i) => {
      const soulId = `concurrent-${i}`;
      // Each soul must exist as a config file (realistic: souls are file-backed).
      // Unique memory path guarantees isolation.
      createSoul({
        id: soulId,
        name: `Concurrent ${i}`,
        system_prompt: 'You are a concurrent test soul.',
        memory_path: `${soulId}/memory.json`
      });
      // Unique-per-soul token that MUST only ever appear in this soul's memory.
      const token = `TOKEN-SOUL-${i}-${Math.random().toString(36).slice(2)}`;
      const userMessages: MemoryMessage[] = [
        { role: 'user', content: `hello from ${token}` }
      ];
      return {
        soulId,
        userMessages,
        token,
        generate: (_soul: any): MemoryMessage[] => [
          { role: 'assistant', content: `reply for ${token}` }
        ]
      };
    });

    const results = await SoulRuntime.runAll(
      specs.map(({ soulId, userMessages, generate }) => ({
        soulId,
        userMessages,
        generate
      }))
    );

    expect(results.length).toBe(N);
    for (let i = 0; i < N; i++) {
      const { soulId, token } = specs[i];
      const store = new SoulMemoryStore(soulId, `${soulId}/memory.json`);
      const messages = store.getMessages();

      // Each soul recorded exactly: 1 user + 1 assistant = 2 messages.
      expect(messages.length).toBe(2);
      expect(messages[0].role).toBe('user');
      expect(messages[1].role).toBe('assistant');

      // Totals check: contains only this soul's own token.
      const all = messages.map((m) => m.content).join(' ');
      expect(all).toContain(token);

      // Leakage check: NO OTHER soul's token may appear here.
      for (let j = 0; j < N; j++) {
        if (j === i) continue;
        expect(all).not.toContain(specs[j].token);
      }
    }
  });

  it('concurrent appends to the SAME soul do not lose messages (race-safe)', async () => {
    const soulId = 'race-soul';
    const store = new SoulMemoryStore(soulId, `${soulId}/memory.json`);
    await store.clear();

    const writes = Array.from({ length: 20 }, (_, i) =>
      store.append([{ role: 'user', content: `msg-${i}` }])
    );
    const counts = await Promise.all(writes);
    const last = counts[counts.length - 1];
    expect(last).toBe(20);

    const messages = store.getMessages();
    expect(messages.length).toBe(20);
    for (let i = 0; i < 20; i++) {
      expect(messages.some((m) => m.content === `msg-${i}`)).toBe(true);
    }
  });
});
