/**
 * AI Service — isomorphic (client + server) operations only.
 *
 * This file is imported by client components, so it MUST NOT import anything
 * that depends on node:fs or other Node.js built-ins.
 *
 * Server-only operations (chatWithTutor, chatWithTutorStream) live in
 * ai.service.server.ts and are imported only from API route handlers.
 */

import { ai } from '../lib/ai/ai-adapter';

// ─── Types ────────────────────────────────────────────────────────────────────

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

// ─── Prompts used client-side (formula analysis) ─────────────────────────────

const FORMULA_ANALYSIS_PROMPT = `VAI TRÒ: Bạn là Chuyên gia Phân tích Đồ thị.
QUY TẮC TOÁN HỌC (BẮT BUỘC):
1. LUÔN dùng '$ ... $' và '$$ ... $$'.
2. TUYỆT ĐỐI KHÔNG dùng '[ ]', '( )', '\\[ \\]', '\\( \\)' cho công thức.
3. Phân tích: Tập xác định, biến thiên, cực trị và ý nghĩa vật lý.`;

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

// ─── Service ──────────────────────────────────────────────────────────────────

export class AIService {
  /**
   * Formula analysis — isomorphic: delegates to /api/analyze on the client.
   */
  public async analyzeFormula(formula: string) {
    if (typeof window === 'undefined') {
      const userPrompt = `Hãy phân tích chuyên sâu về hàm số sau: ${formula}`;
      const content = await ai.generate(userPrompt, FORMULA_ANALYSIS_PROMPT);
      return { content };
    }
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formula }),
    });
    return response.json();
  }

  /**
   * Analyze a document and break it into structured guided knowledge points.
   * Isomorphic: delegates to /api/guided/analyze on the client.
   */
  public async analyzeDocument(input: { text: string }): Promise<GuidedAnalysis> {
    const text = (input.text || '').trim();

    // Client-side: delegate to the API route
    if (typeof window !== 'undefined') {
      const res = await fetch('/api/guided/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        throw new Error(`Guided analyze failed [${res.status}]`);
      }
      return res.json();
    }

    // Server-side: MOCK MODE when no API key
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
      parsed.points = parsed.points.map((p, i) => ({
        id: p.id || `point-${i + 1}`,
        title: p.title || `Điểm kiến thức ${i + 1}`,
        summary: p.summary || '',
        keyPoints: Array.isArray(p.keyPoints) ? p.keyPoints : [],
        mermaid: p.mermaid,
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
    const sentences = clean
      .split(/(?<=[.!?。.\n])\s*/)
      .map((s) => s.trim())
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
        .map((s) => (s.length > 90 ? s.slice(0, 87) + '...' : s));

      points.push({
        id: `point-${i + 1}`,
        title: title.charAt(0).toUpperCase() + title.slice(1),
        summary:
          snippet.length > 160 ? snippet.slice(0, 157) + '...' : snippet || 'Tóm tắt phần này.',
        keyPoints: keyPoints.length ? keyPoints : ['Xem lại nội dung phần này.'],
        ...(i === 0
          ? {
              mermaid: `flowchart TD\n  A[Khởi đầu] --> B[${title.replace(/"/g, "'")}]\n  B --> C[Tóm tắt]\n  C --> D[Ôn tập]`,
            }
          : {}),
      });
    }

    return { topic: clean.slice(0, 60) || 'Tài liệu học tập', points };
  }
}

export const aiService = new AIService();
