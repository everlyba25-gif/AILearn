import { readFile } from 'fs/promises';
import path from 'path';

export interface DocParserConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
}

export async function parseDocumentToMarkdown(filePath: string): Promise<string> {
  const provider = (process.env.DOC_PARSER_PROVIDER || 'google').toLowerCase();
  const apiKey = process.env.DOC_PARSER_API_KEY || '';
  const model = process.env.DOC_PARSER_MODEL || 'gemini-2.5-pro';
  const baseUrl = (process.env.DOC_PARSER_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');

  if (!apiKey) {
    throw new Error('Cấu hình DOC_PARSER_API_KEY chưa được thiết lập trong tệp .env');
  }

  // 1. Read file and convert to base64
  const fileBuffer = await readFile(filePath);
  const base64Data = fileBuffer.toString('base64');
  
  // Determine mimeType
  const ext = path.extname(filePath).toLowerCase();
  let mimeType = 'application/octet-stream';
  if (ext === '.pdf') {
    mimeType = 'application/pdf';
  } else if (['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) {
    mimeType = `image/${ext.substring(1) === 'jpg' ? 'jpeg' : ext.substring(1)}`;
  } else if (['.txt', '.md'].includes(ext)) {
    mimeType = 'text/plain';
  }

  // 2. Build Prompt
  const prompt = `Bạn là một trợ lý số hóa tài liệu chuyên nghiệp. Hãy chuyển đổi tài liệu đính kèm (PDF/Ảnh) này thành định dạng Markdown (Github Flavored Markdown) chất lượng cao nhất theo các quy tắc sau:
1. Nhận diện chính xác tất cả văn bản và bố cục bảng biểu.
2. NHẬN DIỆN VÀ CHUYỂN ĐỔI CÔNG THỨC TOÁN HỌC: Mọi biểu thức toán học hoặc công thức khoa học phải được chuyển đổi sang định dạng LaTeX chuẩn xác, kẹp giữa ký hiệu "$" cho công thức dạng inline (cùng dòng) và "$$" cho công thức dạng block (khối riêng biệt).
3. ĐỐI VỚI HÌNH ẢNH/ĐỒ THỊ/BIỂU ĐỒ: Thay thế hình ảnh bằng một thẻ ảnh Markdown kèm theo phần mô tả chi tiết nội dung của hình ảnh đó bên trong dấu ngoặc kép, ví dụ: ![Sơ đồ mô tả biểu đồ hoặc hình ảnh]().
4. BỎ QUA các phần tiêu đề đầu trang (header), chân trang (footer), số trang để văn bản markdown liền mạch và sạch sẽ nhất.
5. Tuyệt đối không thêm lời giải thích hay nhận xét nào khác ngoài nội dung tài liệu đã được chuyển đổi.`;

  // Check if we use Google Native or OpenAI/OpenRouter compatible structure
  const isGoogleNative = provider === 'google' && baseUrl.includes('generativelanguage.googleapis.com');

  let url = '';
  let headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: any = {};

  if (isGoogleNative) {
    // Native Google Gemini API
    url = `${baseUrl}/v1beta/models/${model}:generateContent?key=${apiKey}`;
    body = {
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: base64Data
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
      }
    };
  } else {
    // OpenAI/OpenRouter compatible endpoint
    url = `${baseUrl}/chat/completions`;
    headers['Authorization'] = `Bearer ${apiKey}`;
    body = {
      model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'file',
              file: {
                filename: path.basename(filePath),
                file_data: `data:${mimeType};base64,${base64Data}`
              }
            }
          ]
        }
      ],
      temperature: 0.1
    };
  }

  console.log(`[DocParser] Sending PDF to ${provider.toUpperCase()} (${model}) via ${isGoogleNative ? 'Direct API' : 'Chat Completions API'}...`);
  
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  const responseText = await response.text();

  if (!response.ok) {
    console.error(`[DocParser] API call failed with status ${response.status}`, responseText);
    throw new Error(`Gemini API Error [${response.status}]: ${responseText.slice(0, 200)}`);
  }

  const data = JSON.parse(responseText);
  
  // Extract output based on provider
  let markdownResult = '';
  if (isGoogleNative) {
    markdownResult = data.candidates?.[0]?.content?.parts?.[0]?.text;
  } else {
    markdownResult = data.choices?.[0]?.message?.content;
  }

  if (!markdownResult) {
    console.error('[DocParser] Response structure invalid or empty:', JSON.stringify(data));
    throw new Error('API returned an empty response. Possible safety filtering or model compatibility issue.');
  }

  return markdownResult;
}
