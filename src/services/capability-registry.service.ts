/**
 * Capability Registry — Layer 2 of the Agent-Native Architecture.
 *
 * A singleton registry of capabilities, the multi-step agent pipelines that
 * take over a conversation (e.g. `chat`, `deep_solve`, `deep_question`,
 * `research`, `visualize`, `quiz`). Adapted from DeepTutor's
 * `deeptutor/runtime/registry/capability_registry.py` to TypeScript.
 *
 * Capabilities MUST self-register (via `registerCapability` or `register`);
 * the registry never hardcodes the capability list — mirroring the Tool
 * Registry pattern in `tool-registry.service.ts`.
 */

import type { ToolContext } from './tool-registry.service';

/** Sink a capability's `run` pushes pipeline events to. */
export interface CapabilityStream {
  /** Open a named pipeline stage. Returns a handle for emitting into it. */
  stage(id: string, label?: string): Promise<void> | void;
  /** Emit content (e.g. streamed tokens) for the active stage. */
  content(chunk: string): void;
  /** Emit a final structured result for the active stage. */
  result(payload: unknown): void;
}

/**
 * Run-time context handed to a capability's `run`. Forward-compatible with the
 * `UnifiedContext` data class that Task 3 will introduce; today it reuses the
 * lightweight `ToolContext` fields and adds the unified conversation fields as
 * optional so capabilities can read/write them without a hard dependency.
 */
export interface CapabilityContext extends ToolContext {
  /** Conversation messages (forward-compatible with UnifiedContext). */
  messages?: unknown[];
  /** Tool ids enabled for this capability run. */
  enabledTools?: string[];
  /** Knowledge base ids available to the capability. */
  knowledgeBases?: string[];
  /** Per-run config overrides. */
  configOverrides?: Record<string, unknown>;
  /** Free-form metadata a capability may attach. */
  metadata?: Record<string, unknown>;
}

/** One step in a capability's pipeline. */
export interface Stage {
  /** Canonical stage id, e.g. `thinking`, `acting`, `responding`. */
  id: string;
  /** Human-readable label (optional). */
  label?: string;
  /** Optional per-stage handler invoked by `runStages`. */
  run?: (context: CapabilityContext, stream: CapabilityStream) => Promise<void>;
}

/** Contract every capability implements. */
export interface BaseCapability {
  /** Canonical capability id, e.g. `chat`, `deep_solve`. */
  id: string;
  /** Display name shown in the UI. */
  name: string;
  /** Human/LLM-readable description. */
  description: string;
  /** Ordered pipeline steps. */
  stages: Stage[];
  /** Capability-specific system prompt. */
  systemPrompt: string;
  /** Run the capability pipeline against the context, pushing to `stream`. */
  run(context: CapabilityContext, stream: CapabilityStream): Promise<void>;
}

/** Id of the capability used when none is selected. */
export const DEFAULT_CAPABILITY_ID = 'chat';

/**
 * Run a capability's `stages` sequentially. Each stage with a `run` handler is
 * invoked; stages without one are still announced via the stream so observers
 * see the full pipeline. Capabilities may call this from their own `run`.
 */
export async function runStages(
  capability: BaseCapability,
  context: CapabilityContext,
  stream: CapabilityStream,
): Promise<void> {
  for (const stage of capability.stages) {
    await stream.stage(stage.id, stage.label);
    if (stage.run) {
      await stage.run(context, stream);
    }
  }
}

/**
 * Singleton registry of all available capabilities.
 *
 * The internal store is a `Map`, intentionally NOT a hardcoded array —
 * capabilities populate it through `register` / `registerCapability`.
 */
export class CapabilityRegistry {
  private readonly _capabilities = new Map<string, BaseCapability>();

  /** Register a capability. Re-registering the same id overwrites. */
  register(capability: BaseCapability): void {
    if (!capability?.id) {
      throw new Error('CapabilityRegistry.register: capability must have a non-empty id');
    }
    this._capabilities.set(capability.id, capability);
  }

  /** Look up a single capability by id; `undefined` if not registered. */
  get(id: string): BaseCapability | undefined {
    return this._capabilities.get(id);
  }

  /** Return every registered capability instance. */
  list(): BaseCapability[] {
    return Array.from(this._capabilities.values());
  }

  /** Return the default capability (`chat`), or `undefined` if not registered. */
  getDefault(): BaseCapability | undefined {
    return this._capabilities.get(DEFAULT_CAPABILITY_ID);
  }
}

/**
 * The global CapabilityRegistry singleton. Capabilities self-register into
 * this instance, so it starts empty and is populated purely by side-effecting
 * registrations.
 */
export const capabilityRegistry = new CapabilityRegistry();

/** Accessor returning the global CapabilityRegistry singleton. */
export function getCapabilityRegistry(): CapabilityRegistry {
  return capabilityRegistry;
}

/**
 * Self-registration helper. Calling this at module top-level makes a capability
 * available without the registry maintaining a hardcoded list.
 */
export function registerCapability(capability: BaseCapability): BaseCapability {
  capabilityRegistry.register(capability);
  return capability;
}
