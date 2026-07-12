import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the AI adapter to avoid external calls during intent routing tests
const mockGenerate = vi.fn();
vi.mock('@/lib/ai/ai-adapter', () => ({
  ai: {
    generate: (...args: any[]) => mockGenerate(...args),
  },
}));

import { routeIntent } from './intent-router';
import { toolRegistry, registerTool } from '@/services/tool-registry.service';
import { capabilityRegistry } from '@/services/capability-registry.service';
import '@/services/study-capabilities.service'; // Seed capabilities

describe('Agent-Native Architecture integration tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Implicit Intent Routing (routeIntent)', () => {
    it('resolves animator intent instantly via regex fast-path', async () => {
      const intent = await routeIntent('vẽ đồ thị của hàm số y = x^2');
      expect(intent).toBe('animator');
      expect(mockGenerate).not.toHaveBeenCalled();
    });

    it('resolves quiz intent instantly via regex fast-path', async () => {
      const intent = await routeIntent('cho mình làm 5 câu trắc nghiệm vật lý');
      expect(intent).toBe('quiz');
      expect(mockGenerate).not.toHaveBeenCalled();
    });

    it('resolves solve intent instantly via regex fast-path', async () => {
      const intent = await routeIntent('hãy giải phương trình bậc hai x^2 - 5x + 6 = 0');
      expect(intent).toBe('solve');
      expect(mockGenerate).not.toHaveBeenCalled();
    });

    it('resolves research intent instantly via regex fast-path', async () => {
      const intent = await routeIntent('nghiên cứu cơ học lượng tử và viết báo cáo phân tích');
      expect(intent).toBe('research');
      expect(mockGenerate).not.toHaveBeenCalled();
    });

    it('falls back to LLM classifier for semantically ambiguous prompt', async () => {
      mockGenerate.mockResolvedValueOnce('solve');
      const intent = await routeIntent('tính toán chi phí xây dựng một ngôi nhà');
      expect(intent).toBe('solve');
      expect(mockGenerate).toHaveBeenCalled();
    });

    it('defaults to chat if LLM classification fails or returns invalid value', async () => {
      mockGenerate.mockRejectedValueOnce(new Error('LLM Timeout'));
      const intent = await routeIntent('chào bạn, hôm nay thế nào?');
      expect(intent).toBe('chat');
    });
  });

  describe('Registry Operations & System Prompt Integration', () => {
    it('verifies Tool Registry schema structure', () => {
      registerTool({
        name: 'web_search',
        description: 'Searches the web',
        parameters: { type: 'object', properties: {} },
        handler: async () => '',
      });

      const tools = toolRegistry.list();
      expect(tools.length).toBeGreaterThan(0);
      for (const tool of tools) {
        expect(tool.name).toBeDefined();
        expect(tool.description).toBeDefined();
        expect(tool.parameters).toBeDefined();
      }
    });

    it('verifies Capability Registry registration', () => {
      const capabilities = capabilityRegistry.list();
      expect(capabilities.length).toBeGreaterThan(0);
      const chatCap = capabilityRegistry.get('chat');
      expect(chatCap).toBeDefined();
      expect(chatCap?.stages).toBeInstanceOf(Array);
    });
  });
});
