import { describe, it, expect, beforeEach } from 'vitest';
import {
  ToolRegistry,
  BaseTool,
  registerTool,
  toolRegistry,
} from './tool-registry.service';

function makeTool(name: string, description = `desc-${name}`): BaseTool {
  return {
    name,
    description,
    parameters: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
    handler: async (params: Record<string, unknown>) => ({ echo: params.query }),
  };
}

describe('ToolRegistry', () => {
  let registry: ToolRegistry;

  beforeEach(() => {
    registry = new ToolRegistry();
  });

  it('register() stores a tool and get() returns it', () => {
    const tool = makeTool('rag');
    registry.register(tool);
    expect(registry.get('rag')).toBe(tool);
    expect(registry.get('rag')?.description).toBe('desc-rag');
  });

  it('get() returns undefined for unknown names', () => {
    expect(registry.get('does_not_exist')).toBeUndefined();
  });

  it('list() returns all registered tools', () => {
    const rag = makeTool('rag');
    const web = makeTool('web_search');
    registry.register(rag);
    registry.register(web);
    const tools = registry.list();
    expect(tools).toHaveLength(2);
    expect(registry.listNames().sort()).toEqual(['rag', 'web_search']);
  });

  it('register() overwrites a tool with the same name', () => {
    registry.register(makeTool('rag', 'first'));
    registry.register(makeTool('rag', 'second'));
    expect(registry.get('rag')?.description).toBe('second');
    expect(registry.list()).toHaveLength(1);
  });

  it('register() throws when name is missing', () => {
    expect(() =>
      registry.register({ ...makeTool('x'), name: '' }),
    ).toThrow();
  });

  it('buildPromptText() renders a list of named tools, skipping unknown', () => {
    registry.register(makeTool('rag', 'Knowledge base retrieval.'));
    registry.register(makeTool('web_search', 'Web search with citations.'));
    const text = registry.buildPromptText(['rag', 'web_search', 'ghost']);
    expect(text).toContain('**rag**: Knowledge base retrieval.');
    expect(text).toContain('**web_search**: Web search with citations.');
    expect(text).not.toContain('ghost');
  });

  it('buildPromptText() supports table format', () => {
    registry.register(makeTool('rag', 'Knowledge base retrieval.'));
    const text = registry.buildPromptText(['rag'], 'table');
    expect(text).toContain('| `rag` | Knowledge base retrieval. |');
  });

  it('buildPromptText() returns empty string when no tools match', () => {
    expect(registry.buildPromptText(['nothing'])).toBe('');
  });

  it('buildPromptText() throws on unsupported format', () => {
    registry.register(makeTool('rag'));
    // @ts-expect-error — exercising the runtime guard with a bad format
    expect(() => registry.buildPromptText(['rag'], 'tree')).toThrow();
  });
});

describe('self-registration (no hardcoded list)', () => {
  it('a fresh ToolRegistry starts empty — nothing is hardcoded', () => {
    const fresh = new ToolRegistry();
    expect(fresh.list()).toHaveLength(0);
    expect(fresh.get('rag')).toBeUndefined();
  });

  it('registerTool() populates the global singleton, and list reflects only registrations', () => {
    const before = toolRegistry.list().length;
    const t = registerTool(makeTool('__self_test_tool'));
    expect(toolRegistry.get('__self_test_tool')).toBe(t);
    expect(toolRegistry.list().length).toBe(before + 1);
    // cleanup so the shared singleton stays clean
    (toolRegistry as unknown as { _tools: Map<string, BaseTool> })._tools.delete(
      '__self_test_tool',
    );
    expect(toolRegistry.get('__self_test_tool')).toBeUndefined();
  });
});
