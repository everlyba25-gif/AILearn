import { ai } from '@/lib/ai/ai-adapter';

/**
 * Automatically determine the learning capability (mode) that best fits
 * the user's input, inspecting the current message and preceding context.
 *
 * Capabilities returned: 'chat' | 'solve' | 'quiz' | 'research' | 'animator'
 */
export async function routeIntent(
  userMessage: string,
  history: Array<{ role: string; content: string }> = []
): Promise<string> {
  const text = userMessage.toLowerCase().trim();

  // Fast-path triggers: Regex checks for instant resolution (0ms cost, 100% precision)
  if (
    text.includes('vẽ đồ thị') ||
    text.includes('vẽ đồ thị hàm số') ||
    text.includes('vẽ hình minh họa') ||
    text.includes('đồ thị động') ||
    text.includes('trực quan hóa') ||
    text.includes('vẽ đồ thị của')
  ) {
    return 'animator';
  }
  if (
    text.includes('trắc nghiệm') ||
    text.includes('kiểm tra kiến thức') ||
    text.includes('tạo câu hỏi') ||
    text.includes('tạo bài kiểm tra') ||
    text.includes('làm quiz') ||
    text.includes('quiz')
  ) {
    return 'quiz';
  }
  if (
    text.includes('giải bài') ||
    text.includes('giải toán') ||
    text.includes('giải phương trình') ||
    text.includes('tính tích phân') ||
    text.includes('tính đạo hàm') ||
    text.includes('giải toán bước')
  ) {
    return 'solve';
  }
  if (
    text.includes('nghiên cứu') ||
    text.includes('tổng hợp tài liệu') ||
    text.includes('phân tích chuyên sâu') ||
    text.includes('lập báo cáo') ||
    text.includes('báo cáo nghiên cứu')
  ) {
    return 'research';
  }

  // LLM classifier fallback for semantic ambiguity
  const systemPrompt = `Bạn là một trợ lý thông minh phân loại ý định (Intent Classifier) của học sinh.
Nhiệm vụ của bạn là đọc tin nhắn mới nhất và lịch sử hội thoại, sau đó phân loại xem yêu cầu này thuộc về chế độ học tập nào trong 5 chế độ sau:
- 'animator': Khi học sinh yêu cầu vẽ đồ thị hàm số, biểu diễn hình học động, trực quan hóa toán học/vật lý.
- 'quiz': Khi học sinh yêu cầu kiểm tra kiến thức, làm bài trắc nghiệm, tạo câu hỏi quiz kiểm tra.
- 'solve': Khi học sinh yêu cầu giải phương trình, giải toán/logic chi tiết, giải bài tập cụ thể.
- 'research': Khi học sinh yêu cầu nghiên cứu chuyên sâu, tổng hợp kiến thức học thuật, viết báo cáo/báo cáo phân tích chi tiết.
- 'chat': Các trường hợp thảo luận thông thường, giải thích khái niệm lý thuyết, trò chuyện tự do.

Hãy CHỈ TRẢ LỜI duy nhất một từ khóa từ danh sách sau: [animator, quiz, solve, research, chat]. Không thêm bất kỳ từ nào khác.`;

  const contextStr = history
    .slice(-3)
    .map((m) => `${m.role === 'user' ? 'Học sinh' : 'Gia sư'}: ${m.content}`)
    .join('\n');
  const prompt = `${contextStr ? `Lịch sử:\n${contextStr}\n\n` : ''}Tin nhắn mới nhất: "${userMessage}"\nPhân loại:`;

  try {
    const response = await ai.generate(prompt, systemPrompt);
    const classification = response.trim().toLowerCase();
    if (['animator', 'quiz', 'solve', 'research', 'chat'].includes(classification)) {
      return classification;
    }
  } catch (err) {
    console.error('Failed to run intent router LLM, falling back to chat:', err);
  }

  return 'chat';
}
