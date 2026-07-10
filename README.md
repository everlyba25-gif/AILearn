# AILearn - Hệ Thống Học Tập Dẫn Dắt Thông Minh

AILearn là nền tảng hỗ trợ học tập và giảng dạy thông minh được thiết kế tối ưu hóa cho trải nghiệm đa nền tảng (Web & Mobile-first). Hệ thống giúp giáo viên và học sinh chuyển đổi số tài liệu học tập, tự động phân tích kiến thức cốt lõi thông qua mô hình đồ thị tri thức (Knowledge Graph), và tương tác học tập trực tiếp cùng trợ lý AI Tutor đa tính cách.

---

## 🚀 Các Tính Năng Trọng Tâm

### 1. Số Hóa Tài Liệu Thông Minh (Document Parser)
*   **Hỗ trợ đa định dạng:** Chuyển đổi các tệp tài liệu học tập phổ biến (**PDF, DOCX, XLSX, PPTX**) sang định dạng Markdown chuẩn.
*   **Nhận diện công thức Toán học:** Trích xuất các biểu thức toán học phức tạp và tự động định dạng sang cú pháp LaTeX chuẩn xác (dạng inline `$` và block `$$`).
*   **Mô tả hình ảnh bằng AI:** Tự động phân tích biểu đồ, hình vẽ và thêm các thẻ mô tả hình ảnh trực quan vào tài liệu đích.
*   **Cơ chế dự phòng kép (Double Fallback):** Hệ thống ưu tiên phân tích chất lượng cao bằng Gemini Native API (hoặc qua OpenRouter), đồng thời tự động chuyển đổi sang bộ công cụ xử lý cục bộ `MarkItDown` (Python) nếu gặp lỗi giới hạn gói dữ liệu hoặc mất kết nối mạng.

### 2. Trình Soạn Thảo & Quản Lý Kho Tài Liệu (Markdown Editor & File Explorer)
*   **Milkdown Crepe Editor:** Tích hợp thanh công cụ mảnh tối giản (Google Docs-style) cố định phía trên màn hình, giúp tối ưu hóa không gian hiển thị và tăng diện tích soạn thảo.
*   **Trình quản lý thư mục tài liệu:** Hiển thị cấu trúc cây thư mục trực quan, hỗ trợ chọn đồng thời nhiều tệp tin và thực hiện gộp nội dung (merge) để nạp trực tiếp vào khung soạn thảo một cách nhanh chóng.

### 3. Thẻ Kiến Thức Dẫn Dắt (Guided Learning Card)
*   **Phân rã bài học:** Tự động phân tích tài liệu và sinh ra các thẻ kiến thức trọng tâm cho từng bài học.
*   **Định dạng trực quan:** Hiển thị công thức toán học sắc nét cùng sơ đồ tư duy bằng **Mermaid** tự động định cấu trúc (được kiểm soát cú pháp dấu ngoặc để tránh lỗi dựng hình).
*   **Hội thoại ngữ cảnh chuyên biệt:** Mỗi thẻ kiến thức đi kèm một hộp thoại Chat riêng biệt, cho phép học sinh thảo luận sâu hơn dựa trên ngữ cảnh tri thức của riêng thẻ đó.

### 4. Hệ Thống Trợ Lý Gia Sư Thông Minh (AI Tutor Agents)
AILearn sở hữu hệ thống đa tác nhân gia sư hoạt động linh hoạt:

#### A. Kiến Trúc Hybrid Cloud & Offline RAG
*   **Chế độ Đám mây (Cloud Agent):** Kết nối qua API Proxy `/api/chat` đến mô hình LLM đám mây hiệu năng cao (như Gemini), tích hợp GraphRAG dựa trên nền tảng quản lý tài liệu Poledoc.
*   **Chế độ Ngoại tuyến (Offline Agent):** Hoạt động trực tiếp trên thiết bị thông qua `offline-ai.service.ts`, sử dụng các mô hình LLM cục bộ (On-device LLM) và lưu trữ dữ liệu tại SQLite hoặc Local Storage để học sinh học tập không cần internet.

#### B. Các Tính Cách Gia Sư (Tutor Souls)
Học sinh có thể lựa chọn 1 trong 3 tính cách gia sư để có trải nghiệm học tập phù hợp nhất:
*   🧠 **Gia Sư Chuyên Sâu (Socratic):** Trả lời đi thẳng vào trọng tâm, phân tích đa chiều dưới góc độ học thuật cao. Trình bày rõ ràng thông qua hệ thống tiêu đề phân cấp và bảng dữ liệu.
*   🎨 **Nhà Minh Họa (Visualizer):** Giải thích kiến thức bằng các ví dụ thực tiễn sinh động, trực quan hóa quy trình thông qua bảng biểu Markdown và sơ đồ Mermaid.
*   ⚡ **Người Truyền Lửa (Motivator):** Kiên nhẫn động viên, chia nhỏ kiến thức phức tạp thành các bước hành động dễ thực hiện nhằm duy trì cảm hứng học tập.

#### C. Các Chế Độ Học Tập & Tư Duy (Study Modes)
*   💬 **Chat (Deep Think):** Giải thích chi tiết khái niệm học thuật và chủ động gợi ý chuyển đổi sang chế độ hoạt họa (Animator) hoặc bài tập kiểm tra (Quiz) dựa trên nhu cầu học sinh.
*   🔍 **Solve (Deep Solve - Đa tác nhân):** Áp dụng quy trình giải quyết vấn đề nâng cao với chu trình 4 bước tự động:
    $$\text{Plan (Lập kế hoạch)} \rightarrow \text{Investigate (Điều tra ngữ cảnh)} \rightarrow \text{Solve (Giải quyết vấn đề)} \rightarrow \text{Verify (Xác minh kết quả)}$$
    Mỗi bước thực hiện đều trích xuất và đính kèm nguồn tài liệu tham khảo cụ thể (`sources`) để đảm bảo tính xác thực.
*   📝 **Quiz (Kiểm Tra Tương Tác):** Tự động sinh ra bộ câu hỏi trắc nghiệm tương tác (3-5 câu) dưới dạng cấu trúc dữ liệu JSON để ứng dụng kết xuất thành các cấu phần câu hỏi có phản hồi đáp án và giải thích chi tiết.
*   🔬 **Research (Nghiên Cứu):** Biên soạn báo cáo tổng hợp chất lượng cao bằng văn phong học thuật, sử dụng bảng so sánh và sơ đồ quy trình Mermaid.
*   🎬 **Animator (Hoạt Họa Động):** Mô tả tọa độ điểm, vector, đồ thị hàm số theo biến số thời gian $t$ dưới dạng JSON để gửi tới bộ dựng 2D Canvas giúp học sinh trực quan hóa công thức Toán/Lý động.
*   📊 **Formula Analysis (Phân Tích Toán Học):** Phân tích sâu phương trình (tập xác định, tiệm cận, sự biến thiên, cực trị và ý nghĩa thực tế).

---

## 🛠️ Công Nghệ & Thư Viện Sử Dụng

### Frontend
*   **Khung phát triển:** Next.js (TypeScript) & React.
*   **Giao diện:** Tailwind CSS, Lucide Icons.
*   **Dựng Markdown & LaTeX:** Milkdown Crepe, React-Markdown, Remark-GFM, Rehype-Katex.

### Backend
*   **API Server:** Python FastAPI & Uvicorn.
*   **Xử lý văn bản:** MarkItDown (Microsoft).

### AI Engines
*   Google Gemini Native API & OpenRouter API.
*   Mô hình cục bộ GGUF/Task chạy offline.

---

## ⚙️ Cấu Hình Hệ Thống

Tạo tệp `.env` tại thư mục gốc của dự án và điền các tham số cấu hình:

```env
DATABASE_URL=postgresql://localhost:5432/poledoc
FRONTEND_PORT=54323
POLEDOC_PORT=9023

# Cấu hình API cho Document Parser & Chat Engine
DOC_PARSER_PROVIDER=google
DOC_PARSER_API_KEY=your_gemini_api_key_here
DOC_PARSER_MODEL=gemini-2.5-pro
DOC_PARSER_BASE_URL=https://generativelanguage.googleapis.com
```

---

## 🏃 Hướng Dẫn Khởi Chạy

Dự án cung cấp kịch bản quản lý tự động thông qua script `run.sh` tại thư mục gốc:

### 1. Khởi động toàn bộ dịch vụ (Frontend + Backend)
```bash
./run.sh --start
```
*Lệnh này sẽ tự động kích hoạt Next.js Frontend trên cổng `54323` và Poledoc Backend trên cổng `9023`.*

### 2. Kiểm tra trạng thái hoạt động
```bash
./run.sh --status
```

### 3. Xem nhật ký hoạt động (Logs) của Backend
```bash
./run.sh --logs
```

### 4. Dừng toàn bộ dịch vụ
```bash
./run.sh --stop
```

---


