/**
 * Study Capabilities — self-registration of the six study modes (chat, solve,
 * quiz, research, animator, deep_solve, …) into the Capability Registry.
 *
 * Layer 2 of the Agent-Native Architecture (see `.claude/skills/agent-native`).
 * This module seeds the registry with one `BaseCapability` per study mode whose
 * `systemPrompt` carries the tutor prompt text the chat route previously read
 * from a hardcoded `STUDY_MODE_PROMPTS` map. Capabilities self-register on
 * import (no hardcoded list lives in the orchestrator), and `getStudyModePrompt`
 * prefers the registry while keeping the seed map as a backward-compatible
 * fallback so chat never breaks.
 */

import { capabilityRegistry, registerCapability, type BaseCapability } from './capability-registry.service';

/** Seed prompt text per study mode (single source of truth for both map + registry). */
export const STUDY_MODE_PROMPTS: Record<string, string> = {
  chat: `VAI TRÒ: Bạn là Gia sư Chuyên sâu (Deep Think Expert).
NGÔN NGỮ: CHỈ SỬ DỤNG TIẾNG VIỆT THUẦN TỤY.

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

/**
 * Maps a UI mode id (with dashes, e.g. `deep-solve`) to its registry capability
 * id (with underscores, e.g. `deep_solve`). Mirrors `MODE_TO_CAPABILITY` in
 * `ModeSelector.tsx` so the UI and the orchestrator agree on capability ids.
 */
export const STUDY_MODE_TO_CAPABILITY: Record<string, string> = {
  'deep-solve': 'deep_solve',
};

/** Normalize a UI mode id into the registry capability id. */
export function capabilityIdForMode(mode: string): string {
  return STUDY_MODE_TO_CAPABILITY[mode] ?? mode;
}

/** Build a minimal prompt-provider capability from a seed prompt. */
function buildCapability(id: string, systemPrompt: string): BaseCapability {
  return {
    id,
    name: id,
    description: `Study mode: ${id}`,
    stages: [],
    systemPrompt,
    run: async () => {},
  };
}

// Self-register every seed mode into the registry (no hardcoded list in the orchestrator).
for (const [mode, prompt] of Object.entries(STUDY_MODE_PROMPTS)) {
  registerCapability(buildCapability(mode, prompt));
}

// `deep-solve` is not a seed key; historically it fell back to the chat prompt.
// Register `deep_solve` so the registry has it and preserves that behavior.
if (!capabilityRegistry.get('deep_solve') && STUDY_MODE_PROMPTS.chat) {
  registerCapability(buildCapability('deep_solve', STUDY_MODE_PROMPTS.chat));
}

/**
 * Resolve the system-prompt text for a study mode.
 *
 * Prefers the Capability Registry (agent-native dispatch). Falls back to the
 * seed `STUDY_MODE_PROMPTS` map (and ultimately the `chat` prompt) so chat keeps
 * working even if registration was skipped.
 */
export function getStudyModePrompt(mode: string): string {
  const cap = capabilityRegistry.get(capabilityIdForMode(mode));
  if (cap?.systemPrompt) return cap.systemPrompt;
  return STUDY_MODE_PROMPTS[mode] ?? STUDY_MODE_PROMPTS.chat;
}
