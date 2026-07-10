/**
 * Core type definitions for the Tutor Souls feature.
 *
 * Each "Soul" is an independent tutor personality persisted as a MARKDOWN file
 * (`<id>.md`) under the `./souls` directory. The file uses a YAML frontmatter
 * block for machine fields and the body for a friendly human description:
 *
 *   ---
 *   id: socratic
 *   name: Gia sư Chuyên sâu
 *   system_prompt: Bạn là một Gia sư Chuyên sâu...
 *   memory_path: socratic/memory.json
 *   avatar: 🧠
 *   description: Chế độ Deep Think...
 *   ---
 *   (Markdown body shown to users editing the personality)
 *
 * Isolation is enforced by construction: every soul points to its own
 * `memory_path`, and no global conversation state is shared between souls.
 */

/** A single stored tutor personality. */
export interface SoulConfig {
  /** Stable unique identifier (also the file stem, e.g. `socratic`). */
  id: string;
  /** Human readable name shown in the UI. */
  name: string;
  /** The system prompt that defines the tutor's personality. */
  system_prompt: string;
  /**
   * Path to this soul's private memory file, RELATIVE to the souls directory
   * (e.g. `socratic/memory.json`). Never shared between souls.
   */
  memory_path: string;
  /** Optional avatar glyph (emoji) for the UI. */
  avatar?: string;
  /** Optional short description shown in the UI. */
  description?: string;
  /** Optional markdown body (the editable prose part of the .md file). */
  body?: string;
  /** Optional raw markdown document (frontmatter + body) as stored on disk. */
  markdown?: string;
}

/** A message persisted inside a soul's isolated memory file. */
export interface MemoryMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  /** Epoch milliseconds when the message was recorded. */
  ts?: number;
}

/** Shape of a soul's memory file. */
export interface SoulMemory {
  soulId: string;
  messages: MemoryMessage[];
}

/** Fields accepted when creating a new soul (id/name/system_prompt required). */
export interface SoulCreateInput {
  id: string;
  name: string;
  system_prompt: string;
  avatar?: string;
  description?: string;
  /** Optional explicit memory path; defaults to `<id>/memory.json`. */
  memory_path?: string;
  /** Optional markdown body / raw markdown document for the soul file. */
  body?: string;
  /** Optional raw markdown source (frontmatter + body) to persist as-is. */
  markdown?: string;
}
