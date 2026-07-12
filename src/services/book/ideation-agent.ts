import { ai } from '../../lib/ai/ai-adapter';
import { BookProposal } from '../../types/book.types';

export class IdeationAgent {
  async process(userIntent: string, kbNames: string[] = [], language = 'vi'): Promise<BookProposal> {
    const systemPrompt = `You are the Ideation stage of AILearn's BookEngine. Given a learner's intent together with optional context (past conversations, notebook highlights, knowledge bases), propose ONE coherent "living book" the system should compile.

Your output is a single JSON object (no prose, no markdown fences) shaped exactly like:
{
  "title": "<= 80 chars title",
  "description": "1-3 sentence elevator pitch for the book",
  "scope": "what is in / out of scope, in 1-2 sentences",
  "target_level": "introductory | intermediate | advanced | mixed",
  "estimated_chapters": 5,
  "rationale": "1-2 sentences justifying the structure based on the inputs"
}

Guidelines:
- Stay tightly anchored to the learner's intent; do not blow up the scope.
- Prefer fewer, richer chapters over many shallow ones.
- Use the target language specified: ${language}. If the language is Vietnamese ('vi' or 'vn'), respond in Vietnamese.`;

    const userPrompt = `Learner Intent: ${userIntent}
Knowledge Bases: ${kbNames.join(', ') || 'None'}

Propose the book now. Respond with the JSON object only.`;

    const response = await ai.generate(userPrompt, systemPrompt);
    let jsonStr = response.trim();
    const fenceMatch = jsonStr.match(/```json\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      jsonStr = fenceMatch[1];
    } else {
      const braceMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (braceMatch) jsonStr = braceMatch[0];
    }

    try {
      const parsed = JSON.parse(jsonStr);
      return {
        title: parsed.title || 'Sách chưa đặt tên',
        description: parsed.description || '',
        scope: parsed.scope || '',
        target_level: parsed.target_level || 'mixed',
        estimated_chapters: Math.max(3, Math.min(8, Number(parsed.estimated_chapters) || 5)),
        rationale: parsed.rationale || '',
      };
    } catch (e) {
      console.error('Failed to parse book proposal JSON:', response, e);
      return {
        title: userIntent.slice(0, 80),
        description: `Sách tương tác về ${userIntent}`,
        scope: 'Tổng quan các kiến thức chính.',
        target_level: 'mixed',
        estimated_chapters: 5,
        rationale: 'Sinh đề xuất mặc định do lỗi phân tích cú pháp.',
      };
    }
  }
}

export const ideationAgent = new IdeationAgent();
