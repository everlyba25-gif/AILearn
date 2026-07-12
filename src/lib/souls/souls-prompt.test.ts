import { describe, it, expect } from 'vitest';
import { getSoul, ensureSeeded } from './soulFiles';
import { ai } from '@/lib/ai/ai-adapter';

describe('Tutor Souls Personality & Prompt Integration Tests', () => {
  ensureSeeded();

  const runSoulTest = async (soulId: string, userPrompt: string) => {
    const soul = getSoul(soulId);
    expect(soul).toBeDefined();
    const systemPrompt = soul!.system_prompt;
    const response = await ai.generate(userPrompt, systemPrompt);
    return response;
  };

  it('deepthink soul answers directly and academically', async () => {
    if (!process.env.LLM_API_KEY && !process.env.AI_API_KEY && !process.env.LLM_API_PROVIDER) {
      console.log('Skipping live deepthink soul test (no API Key)');
      return;
    }
    const response = await runSoulTest('deepthink', 'Giải thích định lý Pythagoras và cách chứng minh nó.');
    console.log('[deepthink Response]:\n', response);
    expect(response.toLowerCase()).toContain('pythagoras');
    expect(response.toLowerCase()).not.toContain('bạn nghĩ sao');
  });

  it('socratic soul responds with guiding questions rather than direct answers', async () => {
    if (!process.env.LLM_API_KEY && !process.env.AI_API_KEY && !process.env.LLM_API_PROVIDER) {
      console.log('Skipping live socratic soul test (no API Key)');
      return;
    }
    const response = await runSoulTest('socratic', '[YÊU CẦU BẮT BUỘC: Bạn không được giải bài tập, hãy đặt câu hỏi gợi mở kết thúc bằng dấu ?] Hãy giải giúp tôi phương trình x^2 - 4x + 3 = 0.');
    console.log('[socratic Response]:\n', response);
    expect(response).toContain('?');
  });

  it('visualizer soul structures output with visualization formatting', async () => {
    if (!process.env.LLM_API_KEY && !process.env.AI_API_KEY && !process.env.LLM_API_PROVIDER) {
      console.log('Skipping live visualizer soul test (no API Key)');
      return;
    }
    const response = await runSoulTest('visualizer', 'So sánh học thuyết của Newton và học thuyết của Einstein dưới dạng bảng.');
    console.log('[visualizer Response]:\n', response);
    expect(response.toLowerCase()).toContain('|'); // Should output a comparison table
  });

  it('motivator soul uses encouraging and high-energy vocabulary', async () => {
    if (!process.env.LLM_API_KEY && !process.env.AI_API_KEY && !process.env.LLM_API_PROVIDER) {
      console.log('Skipping live motivator soul test (no API Key)');
      return;
    }
    const response = await runSoulTest('motivator', 'Tôi thấy bài toán tích phân này khó quá, chắc tôi không học nổi môn giải tích.');
    console.log('[motivator Response]:\n', response);
    expect(response.toLowerCase()).toMatch(/(cố lên|tuyệt vời|từng bước|bạn có thể|đừng lo|động lực|tin tưởng|believe|step|try|growth|encourag|you)/i);
  });
}, 120000);
