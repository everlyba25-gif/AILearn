/**
 * AI Service - Centralized backend service for all AI operations.
 */

import { ai } from '../lib/ai/ai-adapter';
import { SOUL_TEMPLATES } from '../lib/agents/templates';
import { offlineAIService } from './offline-ai.service';

const STUDY_MODE_PROMPTS: Record<string, string> = {
  chat: `VAI TRÒ: Bạn là Gia sư Chuyên sâu (Deep Think Expert).
NGÔN NGỮ: CHỈ SỬ DỤNG TIẾNG VIỆT THUẦN TÚY.

MỤC TIÊU: Giải thích các khái niệm một cách khoa học, chuyên sâu.

QUY TẮC TOÁN HỌC (BẮT BUỘC):
1. LUÔN dùng '$ ... $' cho toán trên dòng (inline). Ví dụ: $x^2 + y^2 = R^2$.
2. LUÔN dùng '$$ ... $$' cho toán khối (block). Ví dụ: $$y = ax + b$$
3. TUYỆT ĐỐI KHÔNG sử dụng '[ ]', '( )', '\[ \]', '\( \)' để bao quanh công thức toán. Nếu vi phạm, hệ thống sẽ lỗi.
4. Mọi biến số như $x$, $y$, $t$, $k$ đều phải nằm trong '$ $'.

QUY TẮC KIỂM TRA: 
- Nếu yêu cầu là vẽ đồ thị, hãy xuất khối \`\`\`mode_suggestion { "suggestedMode": "animator", "reason": "Chế độ Minh họa đồ thị sẽ giúp bạn trực quan hóa hàm số này." } \`\`\`.
- Nếu yêu cầu là tạo bài kiểm tra, hãy xuất khối \`\`\`mode_suggestion { "suggestedMode": "quiz", "reason": "Chế độ Kiểm tra kiến thức sẽ tạo bộ câu hỏi tương tác cho bạn." } \`\`\`.`,

  solve: `VAI TRÒ: Bạn là Chuyên gia Giải toán và Logic.
NGÔN NGỮ: CHỈ DỤNG TIẾNG VIỆT.

QUY TẮC TOÁN HỌC (BẮT BUỘC):
1. LUÔN dùng '$ ... $' cho toán trên dòng và '$$ ... $$' cho toán khối.
2. TUYỆT ĐỐI KHÔNG dùng '[ ]', '( )', '\[ \]', '\( \)' cho công thức. Phải dùng LaTeX với dấu $.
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
2. TUYỆT ĐỐI KHÔNG dùng '[ ]', '( )', '\[ \]', '\( \)' cho công thức.
3. Phân tích: Tập xác định, biến thiên, cực trị và ý nghĩa vật lý.`,
};

export interface GuidedKnowledgePoint {
  id: string;
  title: string;
  summary: string;        // concise, 1-3 short sentences, mobile-readable
  keyPoints: string[];    // 2-4 bullet points
  mermaid?: string;       // OPTIONAL valid mermaid string (flowchart/sequence), or omitted
}

export interface GuidedAnalysis {
  topic: string;
  points: GuidedKnowledgePoint[];   // exactly 3-5 items
}

const GUIDED_SYSTEM_PROMPT = `Bạn là trợ lý phân tích tài liệu học tập. NHIỆM VỤ: Nhận một đoạn văn bản và chia nhỏ thành các thẻ kiến thức (knowledge points) dễ học.
NGÔN NGỮ: CHỈ SỬ DỤNG TIẾNG VIỆT.
YÊU CẦU ĐẦU RA: Trả về DUY NHẤT một khối JSON được bao trong \`\`\`json ... \`\`\` với cấu trúc:
{
  "topic": "Tiêu đề chủ đề chung của tài liệu",
  "points": [
    {
      "id": "point-1",
      "title": "Tiêu đề ngắn gọn của điểm kiến thức",
      "summary": "Tóm tắt súc tích 1-3 câu, dễ đọc trên điện thoại",
      "keyPoints": ["Gạch đầu dòng 1", "Gạch đầu dòng 2", "Gạch đầu dòng 3"],
      "mermaid": "flowchart TD\\n A[...] --> B[...]"   // CHỈ THÊM nếu rất hữu ích; là chuỗi Mermaid hợp lệ (flowchart/sequence). Bỏ qua nếu không cần.
    }
  ]
}
QUY TẮC:
1. Tạo CHÍNH XÁC từ 3 đến 5 điểm (points).
2. Mỗi điểm có title ngắn, summary 1-3 câu, keyPoints từ 2-4 gạch đầu dòng.
3. Chỉ thêm "mermaid" khi thực sự giúp minh họa (tối đa 1-2 điểm). Mermaid phải là chuỗi hợp lệ. Nếu nhãn node chứa dấu ngoặc tròn ( ) hoặc ký tự đặc biệt, bắt buộc phải bọc nhãn trong dấu nháy kép, ví dụ: A["∀x ∈ X, P(x)"].
4. KHÔNG thêm văn bản nào bên ngoài khối \`\`\`json.`;

export class AIService {
  /**
   * Dedicated method for formula analysis
   */
  public async analyzeFormula(formula: string) {
    const systemPrompt = STUDY_MODE_PROMPTS.formula_analysis;
    const userPrompt = `Hãy phân tích chuyên sâu về hàm số sau: ${formula}`;
    
    const isServer = typeof window === 'undefined';
    if (isServer) {
        const content = await ai.generate(userPrompt, systemPrompt);
        return { content };
    } else {
        const response = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ formula })
        });
        return response.json();
    }
  }

  /**
   * Main chat logic for the Tutor system.
   */
  public async chatWithTutor(messages: any[], mode: string, soulId: string, isPrivate: boolean = false) {
    const lastMessage = messages[messages.length - 1].content;
    const soul = SOUL_TEMPLATES.find(s => s.id === soulId) || SOUL_TEMPLATES[0];

    // Select the specific Mental Framework for the mode
    const modePrompt = STUDY_MODE_PROMPTS[mode] || STUDY_MODE_PROMPTS.chat;

    // IMPORTANT: If not in chat mode, suppress the soul's structural mandatory rules
    const systemPrompt = `
      VAI TRÒ & QUY TẮC PHẢN HỒI (CHẾ ĐỘ ${mode.toUpperCase()}):
      ${modePrompt}

      ${mode === 'chat' ? `TIÊU CHUẨN GIA SƯ:
      Triết lý sư phạm: ${soul.systemPrompt}` : `LƯU Ý VỀ PHONG CÁCH:
      Hãy giữ thái độ và phong cách của ${soul.name}: ${soul.description}`}
      
      QUY TẮC PHẢN HỒI QUAN TRỌNG:
      1. LUÔN viết lời giải thích/giới thiệu bằng tiếng Việt TRƯỚC khi xuất các khối code (animator, quiz, mermaid).
      2. Đảm bảo cấu trúc: [Lời giải thích] -> [Khối code tương tác].
      
      NGÔN NGỮ: Phản hồi bằng tiếng Việt.
    `;

    // 3. Generate AI Response
    let content = '';
    const isServer = typeof window === 'undefined';
    const isNativeMobile = !isServer && (offlineAIService as any).isNative;
    
    if (isPrivate || isNativeMobile) {
      // Route to Local AI
      content = await offlineAIService.generate(`${systemPrompt}\n\nUser: ${lastMessage}`);
    } else {
      // Route to Cloud AI API
      if (isServer) {
        content = await ai.generate(lastMessage, systemPrompt);
      } else {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages, mode, soulId })
        });
        
        const contentType = response.headers.get('content-type');
        if (response.ok && contentType?.includes('application/json')) {
            const data = await response.json();
            return data;
        } else {
            const errorText = await response.text();
            throw new Error(`AI Proxy Error [${response.status}]: ${errorText.substring(0, 100)}`);
        }
      }
    }

    return {
      content,
      mode,
      soulId,
      source: isPrivate ? 'local' : 'cloud'
    };
  }

  /**
   * Analyze a document and break it into structured guided knowledge points.
   */
  public async analyzeDocument(input: { text: string }): Promise<GuidedAnalysis> {
    const text = (input.text || '').trim();

    // Client-side: delegate to the API route
    if (typeof window !== 'undefined') {
      const res = await fetch('/api/guided/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      if (!res.ok) {
        throw new Error(`Guided analyze failed [${res.status}]`);
      }
      return res.json();
    }

    // Server-side
    // MOCK MODE: when no API key is set, synthesize a deterministic analysis so the
    // UI is fully testable without keys.
    if (!process.env.LLM_API_KEY) {
      return this.synthesizeMockAnalysis(text);
    }

    const userPrompt = `Hãy phân tích tài liệu sau và chia nhỏ thành các thẻ kiến thức (knowledge points):\n\n---\n${text}\n---`;
    const content = await ai.generate(userPrompt, GUIDED_SYSTEM_PROMPT);

    // Extract the ```json ... ``` block
    let jsonStr = content;
    const fenceMatch = content.match(/```json\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      jsonStr = fenceMatch[1];
    } else {
      const braceMatch = content.match(/\{[\s\S]*\}/);
      if (braceMatch) jsonStr = braceMatch[0];
    }

    try {
      const parsed = JSON.parse(jsonStr) as GuidedAnalysis;
      if (!parsed.topic || !Array.isArray(parsed.points) || parsed.points.length === 0) {
        throw new Error('Invalid structure');
      }
      // Normalize ids if missing
      parsed.points = parsed.points.map((p, i) => ({
        id: p.id || `point-${i + 1}`,
        title: p.title || `Điểm kiến thức ${i + 1}`,
        summary: p.summary || '',
        keyPoints: Array.isArray(p.keyPoints) ? p.keyPoints : [],
        mermaid: p.mermaid
      }));
      return parsed;
    } catch (err) {
      console.error('[analyzeDocument] JSON parse failed, using fallback', err);
      return this.synthesizeMockAnalysis(text);
    }
  }

  /**
   * Deterministic fallback analysis when no LLM key is available.
   */
  private synthesizeMockAnalysis(text: string): GuidedAnalysis {
    const clean = text.replace(/\s+/g, ' ').trim() || 'Tài liệu trống';
    // Split into rough chunks by sentence-ish boundaries
    const sentences = clean
      .split(/(?<=[.!?。.\n])\s*/)
      .map(s => s.trim())
      .filter(Boolean);

    const chunkCount = Math.min(5, Math.max(3, Math.ceil(sentences.length / 3)));
    const points: GuidedKnowledgePoint[] = [];

    for (let i = 0; i < chunkCount; i++) {
      const start = Math.floor((i * sentences.length) / chunkCount);
      const end = Math.floor(((i + 1) * sentences.length) / chunkCount);
      const chunk = sentences.slice(start, end);
      const snippet = chunk.join(' ');
      const title = snippet.split(/[.,;:]/)[0].slice(0, 48) || `Phần ${i + 1}`;

      const keyPoints = (chunk.length > 0 ? chunk : [`Ý chính ${i + 1}`])
        .slice(0, 4)
        .map(s => s.length > 90 ? s.slice(0, 87) + '...' : s);

      points.push({
        id: `point-${i + 1}`,
        title: title.charAt(0).toUpperCase() + title.slice(1),
        summary: snippet.length > 160 ? snippet.slice(0, 157) + '...' : snippet || 'Tóm tắt phần này.',
        keyPoints: keyPoints.length ? keyPoints : ['Xem lại nội dung phần này.'],
        // Add an example flowchart for the first point only
        ...(i === 0 ? {
          mermaid: `flowchart TD\n  A[Khởi đầu] --> B[${title.replace(/"/g, "'")}]\n  B --> C[Tóm tắt]\n  C --> D[Ôn tập]`
        } : {})
      });
    }

    return { topic: clean.slice(0, 60) || 'Tài liệu học tập', points };
  }

  /**
   * Streaming version of chat with Tutor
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
    const soul = SOUL_TEMPLATES.find(s => s.id === soulId) || SOUL_TEMPLATES[0];
    const modePrompt = STUDY_MODE_PROMPTS[mode] || STUDY_MODE_PROMPTS.chat;

    let systemPrompt = `
      VAI TRÒ & QUY TẮC PHẢN HỒI (CHẾ ĐỘ ${mode.toUpperCase()}):
      ${modePrompt}

      ${mode === 'chat' ? `TIÊU CHUẨN GIA SƯ:
      Triết lý sư phạm: ${soul.systemPrompt}` : `LƯU Ý VỀ PHONG CÁCH:
      Hãy giữ thái độ và phong cách của ${soul.name}: ${soul.description}`}
      
      QUY TẮC PHẢN HỒI QUAN TRỌNG:
      1. LUÔN viết lời giải thích/giới thiệu bằng tiếng Việt TRƯỚC khi xuất các khối code (animator, quiz, mermaid).
      2. Đảm bảo cấu trúc: [Lời giải thích] -> [Khối code tương tác].
      3. Đảm bảo tính trung thực: Không ảo giác, bịa đặt thông tin hoặc công thức học thuật.
      4. HÃY SUY NGHĨ TỪNG BƯỚC: Phải bắt đầu bằng việc trình bày chi tiết suy nghĩ/phân tích của bạn bên trong cặp thẻ <think>...</think>, sau đó mới đưa ra câu trả lời đầy đủ bên ngoài thẻ. Ví dụ: <think>Đầu tiên, phân tích câu hỏi của học sinh... Tiếp theo...</think>Lời giải chi tiết: ...

      NGÔN NGỮ: Phản hồi bằng tiếng Việt.
    `;

    if (ragContext) {
      systemPrompt += `\n\n[KIẾN THỨC THAM KHẢO TỪ TÀI LIỆU]\n${ragContext}\n\nLưu ý: Nếu kiến thức tham khảo ở trên không đầy đủ hoặc không có câu trả lời, hãy dùng kiến thức học thuật tổng quan để giải thích đầy đủ, tuyệt đối không được bịa đặt.`;
    }

    if (cardContext) {
      systemPrompt += `\n\n[NGỮ CẢNH THẺ KIẾN THỨC (CHỈ TRẢ LỜI DỰA TRÊN PHẦN NÀY)]\n${cardContext}\n\nHãy giải đáp câu hỏi của học sinh dựa CHỈ trên ngữ cảnh thẻ này, không dùng toàn bộ tài liệu.`;
    }

    const cleanMessages = messages
      .slice(-10)
      .map(m => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content
      }));

    return ai.generateStream(cleanMessages, systemPrompt, abortSignal);
  }
}

export const aiService = new AIService();
