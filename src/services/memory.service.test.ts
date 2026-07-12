import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockQuery = vi.fn();
const mockGenerate = vi.fn();

vi.mock('../lib/db', () => ({
  default: {
    query: (...args: any[]) => mockQuery(...args),
  },
}));

vi.mock('../lib/ai/ai-adapter', () => ({
  ai: {
    generate: (...args: any[]) => mockGenerate(...args),
  },
}));

import {
  mergeMemory,
  parseExtract,
  DEFAULT_MEMORY,
  getUserMemory,
  updateUserMemory,
  type UserMemory
} from './memory.service';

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

describe('getUserMemory & updateUserMemory (Database & LLM Flow)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getUserMemory returns DEFAULT_MEMORY on empty DB result', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const memory = await getUserMemory(1);
    expect(memory).toEqual(DEFAULT_MEMORY);
    expect(mockQuery).toHaveBeenCalledWith(
      'SELECT data FROM user_memory WHERE user_id = $1',
      [1]
    );
  });

  it('getUserMemory returns normalized memory for database rows with missing fields', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{
        data: {
          profile: {
            knowledge_level: 'intermediate',
            // learning_styles is missing
          }
        }
      }]
    });
    const memory = await getUserMemory(1);
    expect(memory.profile.knowledge_level).toBe('intermediate');
    expect(memory.profile.learning_styles).toEqual([]); // defaulted
    expect(memory.summary.progress).toEqual([]); // defaulted
  });

  it('getUserMemory catches DB errors and returns DEFAULT_MEMORY (fail-soft)', async () => {
    mockQuery.mockRejectedValueOnce(new Error('DB failure'));
    const memory = await getUserMemory(1);
    expect(memory).toEqual(DEFAULT_MEMORY);
  });

  it('updateUserMemory skips DB update if AI returns empty or invalid delta', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // getUserMemory returns DEFAULT_MEMORY
    mockGenerate.mockResolvedValueOnce('{}'); // empty delta

    await updateUserMemory(1, 'Hello', 'chat', 'socratic');

    expect(mockGenerate).toHaveBeenCalled();
    // getUserMemory is called, but no INSERT/UPDATE query is run
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('updateUserMemory skips DB update if merged memory is identical to previous memory', async () => {
    // DB returns active goals
    mockQuery.mockResolvedValueOnce({
      rows: [{
        data: {
          profile: {
            knowledge_level: 'beginner',
            learning_styles: [],
            goals: ['learn algebra'],
            preferences: []
          },
          summary: {
            progress: [],
            development: '',
            knowledge_map: []
          }
        }
      }]
    });
    // AI returns duplicate goals_add
    mockGenerate.mockResolvedValueOnce(JSON.stringify({
      profile: {
        goals_add: ['learn algebra']
      }
    }));

    await updateUserMemory(1, 'Hello', 'chat', 'socratic');

    // Should only query to get memory, and skip the insert query because there's no actual change
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('updateUserMemory updates DB when there are real changes in delta', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // default memory
    mockGenerate.mockResolvedValueOnce(JSON.stringify({
      profile: {
        goals_add: ['learn calculus']
      }
    }));
    mockQuery.mockResolvedValueOnce({ rows: [] }); // mock success for INSERT/UPDATE

    await updateUserMemory(1, 'Hello', 'chat', 'socratic');

    // Called once for select, once for insert
    expect(mockQuery).toHaveBeenCalledTimes(2);
    expect(mockQuery.mock.calls[1][0]).toContain('INSERT INTO user_memory');
    expect(mockQuery.mock.calls[1][1][0]).toBe(1); // userId
    const savedData = JSON.parse(mockQuery.mock.calls[1][1][1]);
    expect(savedData.profile.goals).toEqual(['learn calculus']);
  });

  it('updateUserMemory is fail-soft and does not throw on exceptions', async () => {
    mockQuery.mockRejectedValueOnce(new Error('Fatal DB failure'));

    await expect(updateUserMemory(1, 'Hello', 'chat', 'socratic')).resolves.not.toThrow();
  });
});
