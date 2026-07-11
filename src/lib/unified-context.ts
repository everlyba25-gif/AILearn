/**
 * UnifiedContext — cross-capability conversation context (Task 3 of the
 * Agent-Native Architecture).
 *
 * A single context object that flows continuously across *every* capability
 * (chat, deep_solve, research, …) so switching capability never loses context.
 * Each capability may read from and write into it.
 *
 * Relationship to the other layers:
 * - `UnifiedContext` extends `CapabilityContext` (Task 2) — which itself extends
 *   `ToolContext` (Task 1). Because the unified fields are only *narrowed* from
 *   optional to required/concrete, a `UnifiedContext` is directly assignable to
 *   a `CapabilityContext` parameter, so capabilities written against Task 2 keep
 *   working unchanged.
 * - `Message` mirrors the canonical message shape already used by the existing
 *   chat UI (`src/app/page.tsx`, `src/app/web/page.tsx`) and persisted in the
 *   `tutor_messages` table (`role, content, thinking, source`). It is promoted
 *   here as the single shared type so no third, divergent shape is invented.
 */

import type { CapabilityContext } from '@/services/capability-registry.service';
import { DEFAULT_CAPABILITY_ID } from '@/services/capability-registry.service';

/**
 * A single chat message. Shape is intentionally identical to the message model
 * used throughout the existing chat experience and the `tutor_messages` table.
 */
export interface Message {
  /** Stable per-message identifier (monotonic in the UI). */
  id: number;
  /** Author of the message. */
  role: 'user' | 'assistant';
  /** Rendered text content. */
  content: string;
  /** Optional chain-of-thought / reasoning shown to the learner. */
  thinking?: string;
  /** Optional provenance (e.g. RAG source or citation) for the content. */
  source?: string;
}

/**
 * The continuous, cross-capability context. Required fields are narrowed
 * versions of the optional fields declared on `CapabilityContext`, so this
 * remains a valid `CapabilityContext` everywhere one is expected.
 */
export interface UnifiedContext extends CapabilityContext {
  /** Stable session identifier for the conversation. */
  sessionId: string;
  /** Full conversation history for the session. */
  messages: Message[];
  /** Tool ids enabled for this session. */
  enabledTools: string[];
  /** Active capability id driving the agent loop. */
  activeCapability: string;
  /** Knowledge base ids available to the capability. */
  knowledgeBases: string[];
  /** Response language (e.g. "vi", "en"). */
  language: string;
  /** Per-session config overrides. */
  configOverrides: Record<string, unknown>;
  /** Free-form metadata a capability may attach. */
  metadata: Record<string, unknown>;
}

/** Generate a best-effort unique session id, environment-agnostic. */
function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Create a `UnifiedContext` with sensible defaults, overridden by any provided
 * partial fields.
 *
 * Defaults:
 * - `sessionId`   — freshly generated id (override to reuse an existing session)
 * - `messages`    — `[]`
 * - `enabledTools`/`knowledgeBases` — `[]`
 * - `activeCapability` — `DEFAULT_CAPABILITY_ID` (`"chat"`)
 * - `language`    — `"vi"` (AILearn is Vietnamese-first; pass `language: "en"` to switch)
 * - `configOverrides`/`metadata` — `{}`
 */
export function createUnifiedContext(
  partial: Partial<UnifiedContext> = {},
): UnifiedContext {
  return {
    sessionId: partial.sessionId ?? generateSessionId(),
    messages: partial.messages ?? [],
    enabledTools: partial.enabledTools ?? [],
    activeCapability: partial.activeCapability ?? DEFAULT_CAPABILITY_ID,
    knowledgeBases: partial.knowledgeBases ?? [],
    language: partial.language ?? 'vi',
    configOverrides: partial.configOverrides ?? {},
    metadata: partial.metadata ?? {},
  };
}

/**
 * Return a new `UnifiedContext` that is `ctx` with `patch` shallow-merged in.
 * The input is not mutated (immutable update).
 */
export function updateUnifiedContext(
  ctx: UnifiedContext,
  patch: Partial<UnifiedContext>,
): UnifiedContext {
  return { ...ctx, ...patch };
}
