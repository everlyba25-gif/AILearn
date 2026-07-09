/**
 * AI Service — Server-only methods that depend on node:fs (soul file resolution).
 *
 * This module is NEVER imported by client components. It is only used inside
 * Next.js API route handlers (src/app/api/**) which run exclusively on the server.
 *
 * The client-facing `aiService` singleton (ai.service.ts) intentionally omits
 * these methods so the browser bundle stays clean of node:fs.
 */
import { ai } from '../lib/ai/ai-adapter';
import { offlineAIService } from './offline-ai.service';
import { resolveSoul } from '../lib/souls/soulFiles';
import skillsService, { SkillEnvironment } from './skills.service';
import { getUserMemory } from './memory.service';

// ─── Shared prompt library ────────────────────────────────────────────────────

export const STUDY_MODE_PROMPTS: Record<string, string> = {
  chat: `VAI TRÒ: Bạn là Gia sư Chuyên sâu (Deep Think Expert).
NGÔN NGỮ: CHỈ SỬ DỤNG TIẾNG VIỆT THUẦN TÚY.

MỤC TIÊU: Giải thích các khái niệm một cách khoa học, chuyên sâu.

QUY TẮC TOÁN HỌC (BẮT BUỘC):
1. LUÔN dùng '$ ... $' cho toán trên dòng (inline). Ví dụ: $x^2 + y^2 = R^2$.
2. LUÔN dùng '$$ ... $$' cho toán khối (block). Ví dụ: $$y = ax + b$$
3. TUYỆT ĐỐI KHÔNG sử dụng '[ ]', '( )', '\\[ \\]', '\\( \\)' để bao quanh công thức toán. Nếu vi phạm, hệ thống sẽ lỗi.
4. Mọi biến số như $x$, $y$, $t$, $k$ đều phải nằm trong '$ $'.

QUY TẮC KIỂM TRA:
- Nếu yêu cầu là vẽ đồ thị, hãy xuất khối \`\`\`mode_suggestion { "suggestedMode": "animator", "reason": "Chế độ Minh họa đồ thị sẽ giúp bạn trực quan hóa hàm số này." } \`\`\`.
- Nếu yêu cầu là tạo bài kiểm tra, hãy xuất khối \`\`\`mode_suggestion { "suggestedMode": "quiz", "reason": "Chế độ Kiểm tra kiến thức sẽ tạo bộ câu hỏi tương tác cho bạn." } \`\`\`.`,

  solve: `VAI TRÒ: Bạn là Chuyên gia Giải toán và Logic.
NGÔN NGỮ: CHỈ DỤNG TIẾNG VIỆT.

QUY TẮC TOÁN HỌC (BẮT BUỘC):
1. LUÔN dùng '$ ... $' cho toán trên dòng và '$$ ... $$' cho toán khối.
2. TUYỆT ĐỐI KHÔNG dùng '[ ]', '( )', '\\[ \\]', '\\( \\)' cho công thức. Phải dùng LaTeX với dấu $.
3. Trình bày lời giải theo từng bước (Step-by-step).`,

  quiz: `VAI TRÒ: Bạn là Hệ thống Kiểm tra Kiến thức (Assessment Engine).
MỤC TIÊU: Tạo ra bộ câu hỏi trắc nghiệm (3-5 câu) để đánh giá hiểu biết của người dùng về chủ đề được yêu cầu.

QUY TẮC SẮT ĐÁ (JSON FIRST):
1. PHẢI xuất khối dữ liệu JSON trong 'quiz' ĐẦU TIÊN:
\`\`\`quiz
{
  "questions": [
    {
      "question": "Câu hỏi (Dùng $ $ cho toán học)",
      "options": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
      "answer": "Phương án đúng (phải khớp chính xác với một trong các options)",
      "explanation": "Giải thích chi tiết tại sao đúng (Dùng $ $ cho toán học)"
    }
  ]
}
\`\`\`
2. KHÔNG chào hỏi, KHÔNG giải thích bên ngoài trừ khi có hướng dẫn cực ngắn.
3. LUÔN dùng '$ ... $' cho mọi ký hiệu toán học trong câu hỏi và giải thích.`,

  research: `VAI TRÒ: Bạn là Nhà Nghiên cứu và Phân tích Dữ liệu.
MỤC TIÊU: Tổng hợp kiến thức và lập báo cáo chuyên sâu.
QUY TẮC KIỂM TRA: Nếu yêu cầu đơn giản, không cần báo cáo, hãy xuất khối \`\`\`mode_suggestion { "suggestedMode": "chat", "reason": "Câu hỏi này có thể giải đáp nhanh qua Chat." } \`\`\`.
PHONG CÁCH: Sử dụng ngôn ngữ học thuật, tiêu đề (Heading), bảng biểu và sơ đồ Mermaid.
QUY TẮC: Chú trọng vào tính xác thực, đa chiều và cấu trúc báo cáo chuẩn mực.`,

  animator: `VAI TRÒ: Bạn là Chuyên gia Thiết kế Hoạt họa Toán học (Math Scene Designer).
MỤC TIÊU: Trực quan hóa các khái niệm toán học/vật lý phức tạp bằng các "Bối cảnh" (Scenes) động.

QUY TRÌNH TƯ DUY:
1. Phân tích: Xác định các thành phần chính của bài toán (vật thể, lực, quỹ đạo).
2. Thiết kế: Lập kế hoạch các chuyển động theo thời gian 't'.
3. Code: Xuất cấu hình JSON cho Renderer.

ĐỊNH DẠNG ĐẦU RA (BẮT BUỘC):
\`\`\`animator
{
  "title": "Tiêu đề bối cảnh (Dùng $ $ cho toán học)",
  "equations": [
     { "expr": "hàm số x", "label": "Nhãn", "color": "#hex" }
  ],
  "objects": [
     { "type": "point", "x": "hàm của t", "y": "hàm của t", "color": "#hex", "size": 5 },
     { "type": "vector", "start": ["x1", "y1"], "end": ["x2", "y2"], "color": "#hex", "label": "V" },
     { "type": "circle", "center": ["xc", "yc"], "radius": "r", "color": "#hex" },
     { "type": "line", "start": ["x1", "y1"], "end": ["x2", "y2"], "color": "#hex" },
     { "type": "curve", "expr": "hàm của x", "color": "#hex", "label": "Đồ thị" }
  ],
  "parameters": {
     "p": { "min": 0, "max": 10, "default": 5, "label": "Tên tham số" }
  }
}
\`\`\`

LƯU Ý KỸ THUẬT:
- Dùng 't' cho biến thời gian (tự động chạy).
- Dùng các hàm Math chuẩn (sin, cos, exp, sqrt, pi).
- Đưa ra lời giải thích ngắn gọn bằng tiếng Việt sau khối code.`,

  formula_analysis: `VAI TRÒ: Bạn là Chuyên gia Phân tích Đồ thị.
QUY TẮC TOÁN HỌC (BẮT BUỘC):
1. LUÔN dùng '$ ... $' và '$$ ... $$'.
2. TUYỆT ĐỐI KHÔNG dùng '[ ]', '( )', '\\[ \\]', '\\( \\)' cho công thức.
3. Phân tích: Tập xác định, biến thiên, cực trị và ý nghĩa vật lý.`,
};

// ─── Helper: build system prompt from soul + mode ─────────────────────────────

async function buildSystemPrompt(soulId: string, mode: string): Promise<string> {
  const soul = resolveSoul(soulId);
  const modePrompt = STUDY_MODE_PROMPTS[mode] || STUDY_MODE_PROMPTS.chat;

  // Get skills for system prompt (Level 0 - Progressive Disclosure)
  const env: SkillEnvironment = {
    platform: 'web',
    availableToolsets: ['web-search', 'file-ops', 'code-execution']
  };
  const skillsPrompt = skillsService.formatSkillsForSystemPrompt(env);

  // Read persistent learner memory (fail-soft, userId=1 default: no auth yet).
  let memoryBlock = '';
  try {
    const mem = await getUserMemory(1);
    const profileParts: string[] = [
      `- Trình độ: ${mem.profile.knowledge_level}`,
    ];
    if (mem.profile.goals.length) profileParts.push(`- Mục tiêu: ${mem.profile.goals.join(', ')}`);
    if (mem.profile.preferences.length) profileParts.push(`- Sở thích: ${mem.profile.preferences.join(', ')}`);
    if (mem.profile.learning_styles.length) profileParts.push(`- Phong cách học: ${mem.profile.learning_styles.join(', ')}`);
    const knowledgeMap = mem.summary.knowledge_map.length
      ? mem.summary.knowledge_map.join(', ')
      : '(chưa có)';
    memoryBlock = `
[TRÍ NHỚ NGƯỜI HỌC]
${profileParts.join('\n')}
- Bản đồ kiến thức đã khám phá: ${knowledgeMap}
`;
  } catch (err) {
    // Fail-soft: omit the block, do not crash prompt construction.
    console.warn('[Memory] buildSystemPrompt read failed, omitting block:', err);
  }

  return `${memoryBlock}
      VAI TRÒ & QUY TẮC PHẢN HỒI (CHẾ ĐỘ ${mode.toUpperCase()}):
      ${modePrompt}

      ${mode === 'chat' ? `TIÊU CHUẨN GIA SƯ:
      Triết lý sư phạm: ${soul.system_prompt}` : `LƯU Ý VỀ PHONG CÁCH:
      Hãy giữ thái độ và phong cách của ${soul.name}: ${soul.description}`}

      ${skillsPrompt}

      QUY TẮC PHẢN HỒI QUAN TRỌNG:
      1. LUÔN viết lời giải thích/giới thiệu bằng tiếng Việt TRƯỚC khi xuất các khối code (animator, quiz, mermaid).
      2. Đảm bảo cấu trúc: [Lời giải thích] -> [Khối code tương tác].

      NGÔN NGỮ: Phản hồi bằng tiếng Việt.
    `;
}

// ─── Server-only service class ────────────────────────────────────────────────

export class AIServerService {
  /**
   * Main chat logic for the Tutor system.
   * Only called from API routes — never from client components.
   */
  public async chatWithTutor(
    messages: any[],
    mode: string,
    soulId: string,
    isPrivate: boolean = false
  ) {
    const lastMessage = messages[messages.length - 1].content;
    const systemPrompt = await buildSystemPrompt(soulId, mode);
    let content = '';

    if (isPrivate) {
      content = await offlineAIService.generate(`${systemPrompt}\n\nUser: ${lastMessage}`);
    } else {
      content = await ai.generate(lastMessage, systemPrompt);
    }

    return {
      content,
      mode,
      soulId,
      source: isPrivate ? 'local' : 'cloud',
    };
  }

  /**
   * Streaming version of chat with Tutor.
   * Only called from API routes — never from client components.
   */
  public async chatWithTutorStream(
    messages: any[],
    mode: string,
    soulId: string,
    isPrivate: boolean = false,
    ragContext?: string,
    cardContext?: string,
    abortSignal?: AbortSignal
  ): Promise<ReadableStream<string>> {
    let systemPrompt = await buildSystemPrompt(soulId, mode);

    if (ragContext) {
      systemPrompt += `\n\n[KIẾN THỨC THAM KHẢO TỪ TÀI LIỆU]\n${ragContext}\n\nLưu ý: Nếu kiến thức tham khảo ở trên không đầy đủ hoặc không có câu trả lời, hãy dùng kiến thức học thuật tổng quan để giải thích đầy đủ, tuyệt đối không được bịa đặt.`;
    }

    if (cardContext) {
      systemPrompt += `\n\n[NGỮ CẢNH THẺ KIẾN THỨC (CHỈ TRẢ LỜI DỰA TRÊN PHẦN NÀY)]\n${cardContext}\n\nHãy giải đáp câu hỏi của học sinh dựa CHỈ trên ngữ cảnh thẻ này, không dùng toàn bộ tài liệu.`;
    }

    const cleanMessages = messages
      .slice(-10)
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      }));

    return ai.generateStream(cleanMessages, systemPrompt, abortSignal);
  }
}

export const aiServerService = new AIServerService();