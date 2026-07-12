import { ai } from '../../lib/ai/ai-adapter';
import { bookStorage } from '../book-storage.service';
import { Page, Chapter, Block, BlockType, BlockStatus, PageStatus, ContentType } from '../../types/book.types';
import { randomUUID } from 'crypto';

export class BookCompiler {
  private planBlocks(chapter: Chapter): Block[] {
    const templates: Record<ContentType, Array<{ type: BlockType; title: string; params: any }>> = {
      [ContentType.THEORY]: [
        { type: BlockType.TEXT, title: 'Giới thiệu', params: { role: 'intro' } },
        { type: BlockType.CALLOUT, title: 'Ý chính cần nhớ', params: { variant: 'key_idea' } },
        { type: BlockType.TEXT, title: 'Nội dung chi tiết', params: { role: 'core' } },
        { type: BlockType.FLASH_CARDS, title: 'Thẻ ôn tập nhanh', params: { count: 4 } },
        { type: BlockType.QUIZ, title: 'Trắc nghiệm tự đánh giá', params: { count: 3 } },
      ],
      [ContentType.DERIVATION]: [
        { type: BlockType.TEXT, title: 'Đặt vấn đề', params: { role: 'intro' } },
        { type: BlockType.CODE, title: 'Mã nguồn minh họa', params: { language: 'typescript' } },
        { type: BlockType.QUIZ, title: 'Bài tập thực hành', params: { count: 2 } },
      ],
      [ContentType.HISTORY]: [
        { type: BlockType.TEXT, title: 'Bối cảnh lịch sử', params: { role: 'intro' } },
        { type: BlockType.TIMELINE, title: 'Dòng thời gian sự kiện', params: {} },
        { type: BlockType.QUIZ, title: 'Câu hỏi ôn tập', params: { count: 2 } },
      ],
      [ContentType.PRACTICE]: [
        { type: BlockType.TEXT, title: 'Tóm tắt lý thuyết', params: { role: 'intro' } },
        { type: BlockType.QUIZ, title: 'Câu hỏi thực hành', params: { count: 4 } },
      ],
      [ContentType.CONCEPT]: [
        { type: BlockType.TEXT, title: 'Định nghĩa khái niệm', params: { role: 'intro' } },
        { type: BlockType.FLASH_CARDS, title: 'Flashcards khái niệm', params: { count: 5 } },
        { type: BlockType.QUIZ, title: 'Trắc nghiệm nhanh', params: { count: 2 } },
      ],
      [ContentType.OVERVIEW]: [
        { type: BlockType.TEXT, title: 'Giới thiệu sách', params: { role: 'overview' } },
        { type: BlockType.CONCEPT_GRAPH, title: 'Sơ đồ khái niệm toàn sách', params: {} },
      ],
    };

    const template = templates[chapter.content_type] || templates[ContentType.THEORY];
    return template.map((t) => ({
      id: 'blk_' + randomUUID().replace(/-/g, '').slice(0, 10),
      type: t.type,
      status: BlockStatus.PENDING,
      title: t.title,
      params: t.params,
      payload: {},
      source_anchors: [],
      metadata: {},
      created_at: Date.now(),
      updated_at: Date.now(),
    }));
  }

  async compilePage(bookId: string, chapter: Chapter, page: Page, language = 'vi'): Promise<Page> {
    if (!page.blocks || page.blocks.length === 0) {
      page.blocks = this.planBlocks(chapter);
      page.status = PageStatus.PLANNING;
      await bookStorage.savePage(page);
    }

    page.status = PageStatus.GENERATING;
    await bookStorage.savePage(page);

    let hasError = false;
    for (let i = 0; i < page.blocks.length; i++) {
      const block = page.blocks[i];
      if (block.status === BlockStatus.READY) continue;

      block.status = BlockStatus.GENERATING;
      await bookStorage.savePage(page);

      try {
        const generated = await this.generateBlock(block, chapter, language);
        block.payload = generated;
        block.status = BlockStatus.READY;
      } catch (err: any) {
        console.error(`Failed to compile block ${block.id}:`, err);
        block.status = BlockStatus.ERROR;
        block.error = err.message || 'Error compiling block';
        hasError = true;
      }
      block.updated_at = Date.now();
      await bookStorage.savePage(page);
    }

    page.status = hasError ? PageStatus.PARTIAL : PageStatus.READY;
    await bookStorage.savePage(page);
    return page;
  }

  private async generateBlock(block: Block, chapter: Chapter, language: string): Promise<any> {
    const topic = chapter.title;
    const summary = chapter.summary;

    if (block.type === BlockType.TEXT || block.type === BlockType.CALLOUT) {
      const systemPrompt = `You are a professional textbook writer. Write a section in Vietnamese ('vi') for the chapter "${topic}".
Format in clean Markdown. DO NOT output HTML.
${block.type === BlockType.CALLOUT ? 'This is a CALLOUT key idea. Keep it highly focused, concise, under 3 paragraphs.' : 'This is general TEXT. Write 3-5 comprehensive paragraphs explaining the concepts.'}`;
      const userPrompt = `Topic: ${topic}
Description: ${summary}
Section Title: ${block.title}`;

      const content = await ai.generate(userPrompt, systemPrompt);
      return { content };
    }

    if (block.type === BlockType.QUIZ) {
      const count = block.params.count || 3;
      const systemPrompt = `You are a learning assessment designer. Generate exactly ${count} multiple choice questions in Vietnamese ('vi') for the topic "${topic}".
Output MUST be a single JSON object containing a "questions" array, with NO markup fences or explanation.
Format:
{
  "questions": [
    {
      "question": "Question text?",
      "options": ["A. Option 1", "B. Option 2", "C. Option 3", "D. Option 4"],
      "answer": "A. Option 1",
      "explanation": "Why Option 1 is correct..."
    }
  ]
}`;
      const userPrompt = `Generate ${count} quiz questions for: ${topic} (${summary})`;
      const response = await ai.generate(userPrompt, systemPrompt);
      return this.parseJSON(response, { questions: [] });
    }

    if (block.type === BlockType.FLASH_CARDS) {
      const count = block.params.count || 4;
      const systemPrompt = `You are an active recall flashcard designer. Generate exactly ${count} flashcards in Vietnamese ('vi') for "${topic}".
Output MUST be a single JSON object containing a "cards" array, with NO markup fences.
Format:
{
  "cards": [
    {
      "front": "Question/Term/Concept on the front",
      "back": "Answer/Definition/Explanation on the back"
    }
  ]
}`;
      const userPrompt = `Generate ${count} flashcards for: ${topic}`;
      const response = await ai.generate(userPrompt, systemPrompt);
      return this.parseJSON(response, { cards: [] });
    }

    if (block.type === BlockType.CODE) {
      const lang = block.params.language || 'javascript';
      const systemPrompt = `Generate a code example in ${lang} demonstrating concepts for "${topic}" in Vietnamese ('vi').
Output MUST be a single JSON object with NO markup fences:
{
  "code": "// Code here",
  "language": "${lang}",
  "description": "Short explanation of what the code does"
}`;
      const userPrompt = `Generate code example for: ${topic}`;
      const response = await ai.generate(userPrompt, systemPrompt);
      return this.parseJSON(response, { code: '', language: lang, description: '' });
    }

    if (block.type === BlockType.TIMELINE) {
      const systemPrompt = `Generate a historical or concept evolution timeline for "${topic}" in Vietnamese ('vi').
Output MUST be a single JSON object with NO markup fences:
{
  "events": [
    {
      "time": "Year/Phase/Step",
      "title": "Event Name",
      "description": "Brief description of what happened"
    }
  ]
}`;
      const userPrompt = `Generate timeline events for: ${topic}`;
      const response = await ai.generate(userPrompt, systemPrompt);
      return this.parseJSON(response, { events: [] });
    }

    // Default return
    return {};
  }

  private parseJSON(text: string, fallback: any): any {
    let clean = text.trim();
    const fenceMatch = clean.match(/```json\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      clean = fenceMatch[1];
    } else {
      const braceMatch = clean.match(/\{[\s\S]*\}/);
      if (braceMatch) clean = braceMatch[0];
    }
    try {
      return JSON.parse(clean);
    } catch {
      return fallback;
    }
  }
}

export const bookCompiler = new BookCompiler();
