/**
 * Persistent Memory Service — SERVER-ONLY.
 *
 * Maintains an evolving, per-user memory stored as JSONB in Postgres
 * (table `user_memory`). Two dimensions:
 *   (A) profile — identity & preferences of the learner
 *   (B) summary — learning trajectory (progress, development, knowledge_map)
 *
 * This module is NEVER imported by client components. It is only used inside
 * API route handlers and the server-only ai.service.server.ts.
 *
 * Memory is a fail-soft auxiliary: any DB/LLM/parse error is caught
 * internally, logged as a warning, and never thrown to the caller.
 */

import pool from '../lib/db';
import { ai } from '../lib/ai/ai-adapter';

// ─── Types ───────────────────────────────────────────────────────────────────

export type KnowledgeLevel = 'beginner' | 'intermediate' | 'expert';

export interface UserProfile {
  knowledge_level: KnowledgeLevel;
  learning_styles: string[];
  goals: string[];
  preferences: string[];
}

export interface UserSummary {
  progress: string[];
  development: string;
  knowledge_map: string[];
}

export interface UserMemory {
  profile: UserProfile;
  summary: UserSummary;
}

// Extracted delta shape (from LLM) — uses *_add fields for arrays, null to skip.
interface MemoryDelta {
  profile?: {
    knowledge_level?: KnowledgeLevel | null;
    learning_styles_add?: string[];
    goals_add?: string[];
    preferences_add?: string[];
  };
  summary?: {
    progress_add?: string[];
    development_note?: string;
    knowledge_map_add?: string[];
  };
}

// ─── Default memory ──────────────────────────────────────────────────────────

export const DEFAULT_MEMORY: UserMemory = {
  profile: {
    knowledge_level: 'beginner',
    learning_styles: [],
    goals: [],
    preferences: [],
  },
  summary: {
    progress: [],
    development: '',
    knowledge_map: [],
  },
};

// ─── EXTRACT_PROMPT (LLM background extractor) ───────────────────────────────
// Pulled verbatim from skills/persistent-memory/SKILL.md.

const EXTRACT_PROMPT = `Bạn là trợ lý duy trì Bộ nhớ Người học. Nhận đoạn hội thoại, mode hiện tại,
TutorBot hiện tại, và JSON memory HIỆN TẠI. Hãy trích xuất các thay đổi MỚI và
trả về JSON hợp lệ (không markdown, không giải thích) theo schema:
{
  "profile": {
    "knowledge_level": "beginner|intermediate|expert|null",
    "learning_styles_add": ["..."],
    "goals_add": ["..."],
    "preferences_add": ["..."]
  },
  "summary": {
    "progress_add": ["..."],
    "development_note": "một câu về sự tiến bộ nhận thức",
    "knowledge_map_add": ["..."]
  }
}

[QUY TẮC BẮT BUỘC]:
1. Chỉ điền các trường có thông tin MỚI CHƯA CÓ trong JSON memory HIỆN TẠI.
2. Hãy đối chiếu kỹ với sở thích/mục tiêu hiện tại để gộp hoặc bổ sung, tránh đưa vào thông tin trùng lặp hoặc mâu thuẫn ngữ nghĩa (ví dụ: nếu đã có "thích học bằng ví dụ" thì không thêm "muốn có ví dụ").
3. Nếu không có gì mới, trả {} (rỗng).
4. NULL nghĩa là không chắc chắn, giữ nguyên giá trị cũ.`;

// ─── Pure helpers (unit-testable, no DB / no network) ────────────────────────

/**
 * Merge a delta into the previous memory. NEVER overwrites — fields not
 * mentioned in the delta are preserved. Array fields are appended via *_add
 * (deduplicated), knowledge_level is updated only when non-null.
 */
export function mergeMemory(prev: UserMemory, delta: MemoryDelta): UserMemory {
  if (!delta || typeof delta !== 'object') return prev;

  const next: UserMemory = {
    profile: {
      knowledge_level: prev.profile.knowledge_level,
      learning_styles: [...prev.profile.learning_styles],
      goals: [...prev.profile.goals],
      preferences: [...prev.profile.preferences],
    },
    summary: {
      progress: [...prev.summary.progress],
      development: prev.summary.development,
      knowledge_map: [...prev.summary.knowledge_map],
    },
  };

  const dProfile = delta.profile || {};
  if (dProfile.knowledge_level != null) {
    next.profile.knowledge_level = dProfile.knowledge_level;
  }
  if (Array.isArray(dProfile.learning_styles_add)) {
    next.profile.learning_styles = dedupe([
      ...next.profile.learning_styles,
      ...dProfile.learning_styles_add,
    ]);
  }
  if (Array.isArray(dProfile.goals_add)) {
    next.profile.goals = dedupe([...next.profile.goals, ...dProfile.goals_add]);
  }
  if (Array.isArray(dProfile.preferences_add)) {
    next.profile.preferences = dedupe([
      ...next.profile.preferences,
      ...dProfile.preferences_add,
    ]);
  }

  const dSummary = delta.summary || {};
  if (Array.isArray(dSummary.progress_add)) {
    next.summary.progress = dedupe([...next.summary.progress, ...dSummary.progress_add]);
  }
  if (typeof dSummary.development_note === 'string' && dSummary.development_note.trim()) {
    // Keep the latest development note (single string, newest wins).
    next.summary.development = dSummary.development_note;
  }
  if (Array.isArray(dSummary.knowledge_map_add)) {
    next.summary.knowledge_map = dedupe([
      ...next.summary.knowledge_map,
      ...dSummary.knowledge_map_add,
    ]);
  }

  return next;
}

/** Dedupe an array of strings, preserving order. */
function dedupe(arr: string[]): string[] {
  return Array.from(new Set(arr.map((s) => String(s).trim()).filter(Boolean)));
}

/**
 * Safely parse the LLM-extracted JSON. Returns {} on empty / invalid JSON.
 * NEVER throws.
 */
export function parseExtract(raw: string): MemoryDelta {
  if (!raw || typeof raw !== 'string') return {};
  const text = raw.trim();
  if (!text) return {};

  // Strip ```json fences if the model wrapped the output.
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as MemoryDelta;
    }
    return {};
  } catch {
    return {};
  }
}

// ─── Service functions (server-only) ─────────────────────────────────────────

/** Get a user's memory; returns DEFAULT_MEMORY when no row exists or read fails. */
export async function getUserMemory(userId: number): Promise<UserMemory> {
  try {
    const { rows } = await pool.query(
      'SELECT data FROM user_memory WHERE user_id = $1',
      [userId]
    );
    if (rows.length === 0) return cloneMemory(DEFAULT_MEMORY);
    return normalizeMemory(rows[0].data);
  } catch (err) {
    console.warn('[Memory] getUserMemory failed, returning default:', err);
    return cloneMemory(DEFAULT_MEMORY);
  }
}

/** Merge stored data over defaults so missing keys are safe. */
function normalizeMemory(data: any): UserMemory {
  const base = cloneMemory(DEFAULT_MEMORY);
  if (!data || typeof data !== 'object') return base;
  if (data.profile && typeof data.profile === 'object') {
    if (data.profile.knowledge_level) base.profile.knowledge_level = data.profile.knowledge_level;
    if (Array.isArray(data.profile.learning_styles)) base.profile.learning_styles = data.profile.learning_styles;
    if (Array.isArray(data.profile.goals)) base.profile.goals = data.profile.goals;
    if (Array.isArray(data.profile.preferences)) base.profile.preferences = data.profile.preferences;
  }
  if (data.summary && typeof data.summary === 'object') {
    if (Array.isArray(data.summary.progress)) base.summary.progress = data.summary.progress;
    if (typeof data.summary.development === 'string') base.summary.development = data.summary.development;
    if (Array.isArray(data.summary.knowledge_map)) base.summary.knowledge_map = data.summary.knowledge_map;
  }
  return base;
}

/**
 * Background extractor: summarize the conversation into a delta via LLM,
 * merge into existing memory, and upsert back into user_memory.
 * Fail-soft: catches ALL errors (DB/LLM/parse), logs a warning, never throws.
 */
export async function updateUserMemory(
  userId: number,
  conversationText: string,
  mode: string,
  soulId?: string
): Promise<void> {
  try {
    const prev = await getUserMemory(userId);

    const context = `
MODE HIỆN TẠI: ${mode}
TUTORBOT HIỆN TẠI: ${soulId || 'unknown'}
MEMORY HIỆN TẠI:
${JSON.stringify(prev, null, 2)}

HỘI THOẠI (mới nhất):
${conversationText}
`;

    const raw = await ai.generate(context, EXTRACT_PROMPT);
    const delta = parseExtract(raw);
    if (!delta || Object.keys(delta).length === 0) {
      // Nothing new to store.
      return;
    }

    const merged = mergeMemory(prev, delta);
    if (JSON.stringify(merged) === JSON.stringify(prev)) {
      // No actual changes to store.
      return;
    }

    await pool.query(
      `INSERT INTO user_memory (user_id, data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET data = $2::jsonb, updated_at = NOW()`,
      [userId, JSON.stringify(merged)]
    );
  } catch (err) {
    console.warn('[Memory] updateUserMemory failed (skipped):', err);
  }
}

/** Deep-clone a memory so callers never mutate a shared constant. */
function cloneMemory(m: UserMemory): UserMemory {
  return JSON.parse(JSON.stringify(m));
}
