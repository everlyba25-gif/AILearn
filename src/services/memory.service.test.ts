/**
 * Unit tests for the pure, DB/network-free helpers in memory.service.ts.
 * Only mergeMemory and parseExtract are imported — no DB, no LLM.
 */
import { describe, it, expect } from 'vitest';
import { mergeMemory, parseExtract, DEFAULT_MEMORY, type UserMemory } from './memory.service';

const base: UserMemory = {
  profile: {
    knowledge_level: 'beginner',
    learning_styles: ['visual'],
    goals: ['learn calculus'],
    preferences: ['concise'],
  },
  summary: {
    progress: ['limits'],
    development: 'starting out',
    knowledge_map: ['algebra'],
  },
};

describe('mergeMemory', () => {
  it('appends to array fields via *_add (deduplicated)', () => {
    const merged = mergeMemory(base, {
      profile: { learning_styles_add: ['visual', 'auditory'] },
      summary: { knowledge_map_add: ['algebra', 'geometry'] },
    });
    expect(merged.profile.learning_styles).toEqual(['visual', 'auditory']);
    expect(merged.summary.knowledge_map).toEqual(['algebra', 'geometry']);
  });

  it('updates knowledge_level only when non-null', () => {
    const up = mergeMemory(base, { profile: { knowledge_level: 'intermediate' } });
    expect(up.profile.knowledge_level).toBe('intermediate');

    const skip = mergeMemory(base, { profile: { knowledge_level: null } });
    expect(skip.profile.knowledge_level).toBe('beginner');

    const omit = mergeMemory(base, {});
    expect(omit.profile.knowledge_level).toBe('beginner');
  });

  it('preserves fields not mentioned in the delta', () => {
    const merged = mergeMemory(base, { summary: { progress_add: ['derivatives'] } });
    expect(merged.profile.goals).toEqual(['learn calculus']);
    expect(merged.profile.preferences).toEqual(['concise']);
    expect(merged.summary.development).toBe('starting out');
    expect(merged.summary.knowledge_map).toEqual(['algebra']);
  });

  it('returns prev unchanged when delta is {}', () => {
    const merged = mergeMemory(base, {});
    expect(merged).toEqual(base);
  });

  it('detects no actual changes when delta only contains duplicate elements', () => {
    const merged = mergeMemory(base, {
      profile: { learning_styles_add: ['visual'] }
    });
    expect(merged).toEqual(base);
    expect(JSON.stringify(merged) === JSON.stringify(base)).toBe(true);
  });

  it('keeps the latest development note', () => {
    const merged = mergeMemory(base, { summary: { development_note: 'now comfortable with limits' } });
    expect(merged.summary.development).toBe('now comfortable with limits');
  });

  it('does not mutate the prev object', () => {
    const snapshot = JSON.parse(JSON.stringify(base));
    mergeMemory(base, { profile: { goals_add: ['master proofs'] } });
    expect(base).toEqual(snapshot);
  });

  it('returns default memory when prev is missing fields', () => {
    const merged = mergeMemory(DEFAULT_MEMORY, {
      profile: { knowledge_level: 'expert', goals_add: ['g'] },
      summary: { progress_add: ['p'] },
    });
    expect(merged.profile.knowledge_level).toBe('expert');
    expect(merged.profile.goals).toEqual(['g']);
    expect(merged.summary.progress).toEqual(['p']);
  });
});

describe('parseExtract', () => {
  it('returns {} for empty string', () => {
    expect(parseExtract('')).toEqual({});
  });

  it('returns {} for invalid JSON', () => {
    expect(parseExtract('not json at all')).toEqual({});
    expect(parseExtract('{ broken')).toEqual({});
  });

  it('parses valid JSON (plain)', () => {
    const raw = '{"profile":{"knowledge_level":"intermediate"},"summary":{"progress_add":["x"]}}';
    expect(parseExtract(raw)).toEqual({
      profile: { knowledge_level: 'intermediate' },
      summary: { progress_add: ['x'] },
    });
  });

  it('parses valid JSON wrapped in ```json fences', () => {
    const raw = '```json\n{"profile":{"goals_add":["g"]}}\n```';
    expect(parseExtract(raw)).toEqual({ profile: { goals_add: ['g'] } });
  });

  it('returns {} when JSON is a non-object (array)', () => {
    expect(parseExtract('[1,2,3]')).toEqual({});
  });

  it('never throws on garbage input', () => {
    expect(() => parseExtract('### @@@ ~~~')).not.toThrow();
    expect(() => parseExtract('   ')).not.toThrow();
  });
});
