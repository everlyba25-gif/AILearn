/**
 * Tool Registry — Layer 1 of the Agent-Native Architecture.
 *
 * A singleton registry of lightweight, single-function tools the LLM calls on
 * demand (e.g. `rag`, `web_search`, `reason`, `brainstorm`). Adapted from
 * DeepTutor's `deeptutor/runtime/registry/tool_registry.py` to TypeScript.
 *
 * Tools MUST self-register (via `registerTool` or `register`); the registry
 * never hardcodes the tool list. `buildPromptText` renders a textual
 * description of the enabled tools for Level 0 progressive disclosure in the
 * system prompt.
 */

/** Minimal JSON-Schema shape for a tool's parameter block. */
export interface JSONSchema {
  type: 'object';
  properties?: Record<string, unknown>;
  required?: string[];
  [key: string]: unknown;
}

/** Run-time context handed to a tool's handler. */
export interface ToolContext {
  /** Stable session identifier for the conversation. */
  sessionId?: string;
  /** Active capability id driving the agent loop. */
  activeCapability?: string;
  /** Knowledge bases the tool may draw from. */
  knowledgeBases?: string[];
  /** Response language (e.g. "vi", "en"). */
  language?: string;
  /** Free-form overrides/metadata a capability may inject. */
  config?: Record<string, unknown>;
  /** Any other cross-cutting context values. */
  [key: string]: unknown;
}

/** Contract every tool implements. */
export interface BaseTool {
  /** Canonical tool name, e.g. `rag`, `web_search`, `reason`. */
  name: string;
  /** Human/LLM-readable description of what the tool does. */
  description: string;
  /** JSON Schema describing the tool's parameters. */
  parameters: JSONSchema;
  /** Processing function invoked by the orchestrator. */
  handler: (params: Record<string, unknown>, context: ToolContext) => Promise<unknown>;
}

/** Output format accepted by `buildPromptText`. */
export type PromptFormat = 'list' | 'table';

/** Prompt-rendering options for `buildPromptText`. */
export interface BuildPromptOptions {
  /** Response language (currently informational; reserved for future i18n). */
  language?: string;
  /** Title shown above the rendered tool list. */
  title?: string;
}

/**
 * Singleton registry of all available tools.
 *
 * The internal store is a `Map`, intentionally NOT a hardcoded array — tools
 * populate it through `register` / `registerTool`.
 */
export class ToolRegistry {
  private readonly _tools = new Map<string, BaseTool>();

  /** Register a tool. Re-registering the same name overwrites. */
  register(tool: BaseTool): void {
    if (!tool?.name) {
      throw new Error('ToolRegistry.register: tool must have a non-empty name');
    }
    this._tools.set(tool.name, tool);
  }

  /** Look up a single tool by name; `undefined` if not registered. */
  get(name: string): BaseTool | undefined {
    return this._tools.get(name);
  }

  /** Return every registered tool instance. */
  list(): BaseTool[] {
    return Array.from(this._tools.values());
  }

  /** Return the names of every registered tool. */
  listNames(): string[] {
    return Array.from(this._tools.keys());
  }

  /**
   * Render a textual description of the named tools for injection into the
   * system prompt (Level 0 progressive disclosure). Unknown names are skipped.
   */
  buildPromptText(
    names: string[],
    format: PromptFormat = 'list',
    options: BuildPromptOptions = {},
  ): string {
    const tools = names
      .map((n) => this.get(n))
      .filter((t): t is BaseTool => t !== undefined);

    if (tools.length === 0) return '';

    const title = options.title ?? 'Available tools';
    const header = `### ${title}`;

    if (format === 'table') {
      const rows = tools
        .map((t) => `| \`${t.name}\` | ${t.description} |`)
        .join('\n');
      return `${header}\n\n| Tool | Description |\n| --- | --- |\n${rows}`;
    }

    if (format === 'list') {
      const items = tools
        .map((t) => `- **${t.name}**: ${t.description}`)
        .join('\n');
      return `${header}\n\n${items}`;
    }

    throw new Error(`ToolRegistry.buildPromptText: unsupported format "${format}"`);
  }
}

/**
 * The global ToolRegistry singleton. Tools self-register into this instance,
 * so it starts empty and is populated purely by side-effecting registrations.
 */
export const toolRegistry = new ToolRegistry();

/** Accessor returning the global ToolRegistry singleton. */
export function getToolRegistry(): ToolRegistry {
  return toolRegistry;
}

/**
 * Self-registration helper. Calling this at module top-level makes a tool
 * available without the registry maintaining a hardcoded list.
 */
export function registerTool(tool: BaseTool): BaseTool {
  toolRegistry.register(tool);
  return tool;
}
