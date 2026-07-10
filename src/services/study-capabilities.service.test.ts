import { describe, it, expect } from 'vitest';
// Import for side effects: self-registers the study capabilities into the global
// CapabilityRegistry. (vitest isolates modules per test file, so this does not
// leak into other suites.)
import {
  capabilityRegistry,
  type BaseCapability,
} from './capability-registry.service';
import {
  STUDY_MODE_PROMPTS,
  getStudyModePrompt,
  capabilityIdForMode,
  STUDY_MODE_TO_CAPABILITY,
} from './study-capabilities.service';

describe('study-capabilities self-registration', () => {
  it('registers every seed study mode into the Capability Registry', () => {
    for (const id of Object.keys(STUDY_MODE_PROMPTS)) {
      const cap = capabilityRegistry.get(id);
      expect(cap, `expected capability "${id}" to be registered`).toBeDefined();
      expect(cap?.systemPrompt).toBe(STUDY_MODE_PROMPTS[id]);
    }
  });

  it('registers deep_solve (UI deep-solve maps to the underscore capability id)', () => {
    expect(STUDY_MODE_TO_CAPABILITY['deep-solve']).toBe('deep_solve');
    expect(capabilityRegistry.get('deep_solve')?.systemPrompt).toBeTruthy();
    expect(capabilityIdForMode('deep-solve')).toBe('deep_solve');
  });

  it('each registered capability satisfies the BaseCapability contract', () => {
    for (const cap of capabilityRegistry.list()) {
      expect(cap.id).toBeTruthy();
      expect(cap.name).toBeTruthy();
      expect(typeof cap.description).toBe('string');
      expect(Array.isArray(cap.stages)).toBe(true);
      expect(typeof cap.systemPrompt).toBe('string');
      expect(typeof cap.run).toBe('function');
    }
  });
});

describe('getStudyModePrompt dispatch', () => {
  it('prefers the Capability Registry for a registered mode', () => {
    const chat = capabilityRegistry.get('chat')!;
    expect(getStudyModePrompt('chat')).toBe(chat.systemPrompt);
    expect(getStudyModePrompt('chat')).not.toBe(STUDY_MODE_PROMPTS.solve);
  });

  it('maps UI mode ids to capability ids (deep-solve -> deep_solve)', () => {
    const expected = capabilityRegistry.get('deep_solve')!.systemPrompt;
    expect(getStudyModePrompt('deep-solve')).toBe(expected);
  });

  it('falls back to the seed map for an unknown mode', () => {
    expect(getStudyModePrompt('totally_unknown_mode')).toBe(STUDY_MODE_PROMPTS.chat);
  });

  it('falls back to chat prompt when the registry has no capability (compat)', () => {
    // Build a minimal BaseCapability to satisfy the type for the stub.
    const stub: BaseCapability = {
      id: 'x',
      name: 'x',
      description: 'x',
      stages: [],
      systemPrompt: '',
      run: async () => {},
    };
    void stub;
    // With no override, an unknown mode resolves to the chat seed prompt.
    expect(getStudyModePrompt('nope')).toBe(STUDY_MODE_PROMPTS.chat);
  });
});

describe('chat orchestration no longer hardcodes the prompt map', () => {
  it('the seed map is exported from the dedicated module, not the server service', async () => {
    // Importing the server service must not re-export STUDY_MODE_PROMPTS;
    // the source of truth now lives in study-capabilities.service.
    const mod = await import('./ai.service.server');
    expect('STUDY_MODE_PROMPTS' in mod).toBe(false);
  });
});
