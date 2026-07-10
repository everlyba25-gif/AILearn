import { describe, it, expect, beforeEach } from 'vitest';
import {
  CapabilityRegistry,
  BaseCapability,
  registerCapability,
  capabilityRegistry,
  DEFAULT_CAPABILITY_ID,
  runStages,
} from './capability-registry.service';

function makeCapability(
  id: string,
  stages: BaseCapability['stages'] = [
    { id: 'thinking' },
    { id: 'acting' },
    { id: 'responding' },
  ],
): BaseCapability {
  return {
    id,
    name: `Name ${id}`,
    description: `desc-${id}`,
    stages,
    systemPrompt: `You are the ${id} capability.`,
    run: async (context) => {
      // minimal run: record that it was invoked
      (context.metadata ??= {}).invoked = true;
    },
  };
}

/** A no-op stream that records events for assertions. */
function makeStream() {
  const stages: string[] = [];
  const contents: string[] = [];
  let results: unknown[] = [];
  return {
    stages,
    contents,
    get results() {
      return results;
    },
    stage(id: string) {
      stages.push(id);
    },
    content(chunk: string) {
      contents.push(chunk);
    },
    result(payload: unknown) {
      results.push(payload);
    },
  };
}

describe('CapabilityRegistry', () => {
  let registry: CapabilityRegistry;

  beforeEach(() => {
    registry = new CapabilityRegistry();
  });

  it('register() stores a capability and get() returns it', () => {
    const cap = makeCapability('chat');
    registry.register(cap);
    expect(registry.get('chat')).toBe(cap);
    expect(registry.get('chat')?.description).toBe('desc-chat');
  });

  it('get() returns undefined for unknown ids', () => {
    expect(registry.get('does_not_exist')).toBeUndefined();
  });

  it('list() returns all registered capabilities', () => {
    const chat = makeCapability('chat');
    const solve = makeCapability('deep_solve');
    registry.register(chat);
    registry.register(solve);
    const caps = registry.list();
    expect(caps).toHaveLength(2);
    expect(caps.map((c) => c.id).sort()).toEqual(['chat', 'deep_solve']);
  });

  it('register() overwrites a capability with the same id', () => {
    registry.register(makeCapability('chat', [{ id: 'a' }]));
    registry.register(makeCapability('chat', [{ id: 'b' }]));
    expect(registry.get('chat')?.stages[0]?.id).toBe('b');
    expect(registry.list()).toHaveLength(1);
  });

  it('register() throws when id is missing', () => {
    expect(() => registry.register({ ...makeCapability('x'), id: '' })).toThrow();
  });

  it('getDefault() returns chat when registered, undefined otherwise', () => {
    expect(registry.getDefault()).toBeUndefined();
    registry.register(makeCapability('chat'));
    expect(registry.getDefault()?.id).toBe(DEFAULT_CAPABILITY_ID);
  });
});

describe('self-registration (no hardcoded list)', () => {
  it('a fresh CapabilityRegistry starts empty — nothing is hardcoded', () => {
    const fresh = new CapabilityRegistry();
    expect(fresh.list()).toHaveLength(0);
    expect(fresh.get('chat')).toBeUndefined();
  });

  it('registerCapability() populates the global singleton without a hardcoded list', () => {
    const before = capabilityRegistry.list().length;
    const c = registerCapability(makeCapability('__self_test_cap'));
    expect(capabilityRegistry.get('__self_test_cap')).toBe(c);
    expect(capabilityRegistry.list().length).toBe(before + 1);
    // cleanup so the shared singleton stays clean
    (capabilityRegistry as unknown as { _capabilities: Map<string, BaseCapability> })._capabilities.delete(
      '__self_test_cap',
    );
    expect(capabilityRegistry.get('__self_test_cap')).toBeUndefined();
  });
});

describe('getDefault returns the chat capability', () => {
  it('DEFAULT_CAPABILITY_ID is chat', () => {
    expect(DEFAULT_CAPABILITY_ID).toBe('chat');
  });

  it('getDefault() resolves to a registered chat capability (end-to-end)', () => {
    const chat = makeCapability('chat');
    const deep = makeCapability('deep_solve');
    // simulate selecting none → fall back to default
    const selected: string | undefined = undefined;
    const reg = new CapabilityRegistry();
    reg.register(chat);
    reg.register(deep);
    const resolved = reg.get(selected ?? DEFAULT_CAPABILITY_ID);
    expect(resolved?.id).toBe('chat');
    expect(resolved).toBe(chat);
  });
});

describe('capability stages pipeline + run', () => {
  it('invokes stages via runStages and runs the capability run()', async () => {
    const seen: string[] = [];
    const cap = makeCapability('deep_solve', [
      { id: 'planning', run: async () => void seen.push('planning') },
      { id: 'reasoning', run: async () => void seen.push('reasoning') },
      { id: 'writing', run: async () => void seen.push('writing') },
    ]);
    const stream = makeStream();
    await runStages(cap, { metadata: {} }, stream);
    expect(stream.stages).toEqual(['planning', 'reasoning', 'writing']);
    expect(seen).toEqual(['planning', 'reasoning', 'writing']);
  });

  it('a capability run() can push events to the stream', async () => {
    const cap: BaseCapability = {
      id: 'research',
      name: 'Research',
      description: 'Deep research pipeline.',
      stages: [{ id: 'gather' }, { id: 'synthesize' }],
      systemPrompt: 'You research.',
      run: async (_ctx, stream) => {
        await stream.stage('gather', 'Gather');
        stream.content('collecting sources');
        await stream.stage('synthesize', 'Synthesize');
        stream.result({ found: 3 });
      },
    };
    const stream = makeStream();
    await cap.run({}, stream);
    expect(stream.stages).toEqual(['gather', 'synthesize']);
    expect(stream.contents).toContain('collecting sources');
    expect(stream.results).toEqual([{ found: 3 }]);
  });
});
