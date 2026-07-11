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
import { getStudyModePrompt } from './study-capabilities.service';

// ─── Helper: build system prompt from soul + mode ─────────────────────────────

async function buildSystemPrompt(soulId: string, mode: string): Promise<string> {
  const soul = resolveSoul(soulId);
  // Dispatch through the Capability Registry (agent-native). Falls back to the
  // seed map (and the chat prompt) when no capability is registered — never
  // breaks the existing chat flow.
  const modePrompt = getStudyModePrompt(mode);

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
    const limitArray = (arr: string[]) => arr.slice(-10);
    if (mem.profile.goals.length) profileParts.push(`- Mục tiêu: ${limitArray(mem.profile.goals).join(', ')}`);
    if (mem.profile.preferences.length) profileParts.push(`- Sở thích: ${limitArray(mem.profile.preferences).join(', ')}`);
    if (mem.profile.learning_styles.length) profileParts.push(`- Phong cách học: ${limitArray(mem.profile.learning_styles).join(', ')}`);
    const knowledgeMap = mem.summary.knowledge_map.length
      ? limitArray(mem.summary.knowledge_map).join(', ')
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