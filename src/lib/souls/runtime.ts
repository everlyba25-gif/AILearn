/**
 * SoulRuntime — spin up multiple independent tutor instances and run them
 * concurrently with NO cross-contamination.
 *
 * Each `SoulInstance`:
 *   - is bound to exactly ONE soul id (resolved from the file-based module),
 *   - owns its OWN `SoulMemoryStore` (its private memory file),
 *   - never references any shared conversation buffer.
 *
 * `SoulRuntime.runAll` launches N independent instances and awaits all of them
 * via `Promise.all`. Because every instance writes only to its own file through
 * its own serialized mutex, parallel execution cannot leak data between souls.
 */
import { resolveSoul } from './soulFiles';
import { SoulMemoryStore, createMemoryStore } from './memoryStore';
import type { MemoryMessage, SoulConfig } from './types';

export interface SoulRunResult {
  soulId: string;
  name: string;
  messageCount: number;
}

/**
 * One independent tutor. Holds a single soul config + a single memory store.
 * The store is private; nothing is shared between instances.
 */
export class SoulInstance {
  public readonly soul: SoulConfig;
  public readonly memory: SoulMemoryStore;

  constructor(soul: SoulConfig) {
    this.soul = soul;
    this.memory = createMemoryStore(soul.id);
  }

  /**
   * Simulate/record the soul responding to a batch of user messages. In a real
   * system the `respond` callback would call the LLM; here we accept the
   * produced messages and persist them to THIS soul's isolated memory only.
   *
   * `generate` is given the soul so callers can derive personality-specific
   * content, and must return the assistant messages to persist.
   */
  public async run(
    userMessages: MemoryMessage[],
    generate: (soul: SoulConfig) => MemoryMessage[] | Promise<MemoryMessage[]>
  ): Promise<SoulRunResult> {
    // Persist the user's turns to this soul's own memory first.
    if (userMessages.length > 0) {
      await this.memory.append(userMessages);
    }
    // Generate (and persist) the assistant's reply — isolated to this store.
    const assistantMessages = await generate(this.soul);
    if (assistantMessages.length > 0) {
      await this.memory.append(assistantMessages);
    }
    return {
      soulId: this.soul.id,
      name: this.soul.name,
      messageCount: this.memory.getMessages().length
    };
  }
}

export class SoulRuntime {
  /** Build an instance for a known soul id (falls back to default if unknown). */
  public static createInstance(soulId?: string | null): SoulInstance {
    const soul = resolveSoul(soulId);
    return new SoulInstance(soul);
  }

  /**
   * Spin up multiple independent soul instances (by id) and run them all in
   * parallel. Each instance is fully isolated; `Promise.all` awaits completion.
   *
   * @param specs  list of { soulId, userMessages, generate }
   * @returns results keyed in the same order as `specs`.
   */
  public static async runAll(
    specs: Array<{
      soulId: string;
      userMessages: MemoryMessage[];
      generate: (soul: SoulConfig) => MemoryMessage[] | Promise<MemoryMessage[]>;
    }>
  ): Promise<SoulRunResult[]> {
    const instances = specs.map((s) => ({
      spec: s,
      instance: SoulRuntime.createInstance(s.soulId)
    }));

    return Promise.all(
      instances.map(async ({ spec, instance }) =>
        instance.run(spec.userMessages, spec.generate)
      )
    );
  }
}
