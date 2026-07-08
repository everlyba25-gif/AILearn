# Hướng Dẫn Chi Tiết Về AI Tutor Agents (AILearn)

Tài liệu này trình bày chi tiết về cấu trúc, tính năng, thuật toán phân phối và quy tắc xử lý nghiệp vụ của hệ thống **AI Tutor Agents** trong nền tảng AILearn.

---

## 1. Kiến Trúc Tổng Quan (Hybrid Cloud & Offline RAG)

Hệ thống AI Tutor trong AILearn được thiết kế theo mô hình **Lai (Hybrid)** nhằm tối ưu hóa hiệu năng và khả năng hoạt động ngoại tuyến (Offline):

```mermaid
graph TD
    A[Yêu cầu của Người dùng] --> B{Kiểm tra Chế độ}
    B -- Trực tuyến / Cloud --> C[Cloud AI Agent API - Gemini/Claude]
    B -- Ngoại tuyến / Mobile --> D[Offline AI Service - Local LLM]
    C --> E[Tích hợp GraphRAG Poledoc]
    D --> F[Lưu trữ ON-Device SQLite / Local Storage]
```

*   **Cloud AI (Trực tuyến)**: Định tuyến qua API Proxy `/api/chat` kết nối với mô hình LLM đám mây hiệu năng cao (như Gemini). Tự động tích hợp tri thức dạng GraphRAG thông qua hệ thống tài liệu Poledoc.
*   **Offline AI (Ngoại tuyến)**: Chạy trực tiếp trên thiết bị di động (Mobile-first) thông qua `offline-ai.service.ts` để sinh phản hồi hoàn toàn cục bộ khi không có mạng.

---

## 2. Tính Cách Gia Sư (Tutor Souls)

AILearn cung cấp 3 khuôn mẫu tính cách gia sư chính được cấu hình thông qua `SOUL_TEMPLATES`:

| Tính Cách | Biểu Tượng | Vai Trò & Mục Tiêu | Quy Tắc Nhận Diện Hệ Thống (System Prompt) |
| :--- | :---: | :--- | :--- |
| **Gia sư Chuyên sâu** (Socratic) | 🧠 | Deep Think: Đi thẳng vào trọng tâm, phân tích đa chiều, học thuật cao. | Trả lời trực diện, không đặt câu hỏi gợi mở vòng vo. Phân tích vấn đề dưới góc độ nguyên lý, ứng dụng, tác động và bằng chứng khoa học. Trình bày rõ ràng bằng tiêu đề và bảng biểu. |
| **Nhà Minh họa** (Visualizer) | 🎨 | Trực quan hóa mọi kiến thức bằng hình ảnh, sơ đồ và ví dụ. | Sử dụng các ví dụ thực tiễn sinh động, cấu trúc bảng Markdown và sơ đồ quy trình dạng Mermaid. |
| **Người Truyền Lửa** (Motivator) | ⚡ | Kiên nhẫn, truyền năng lượng tích cực và tạo động lực học tập. | Động viên người học, chia nhỏ các kiến thức phức tạp thành những bước đi (Action Steps) nhỏ, dễ thực hiện và tạo cảm hứng. |

---

## 3. Chế Độ Học Tập & Tư Duy (Study Modes)

Mỗi cuộc hội thoại được cấu hình chạy theo một **Chế độ Học tập (Study Mode)** xác định trong `STUDY_MODE_PROMPTS` để áp dụng khung tư duy chuyên biệt:

### 1. Chat (Deep Think)
*   **Mục tiêu**: Giải thích khái niệm học thuật sâu sắc.
*   **Hành vi**: Tự động gợi ý chuyển sang chế độ **Animator** (nếu người dùng muốn vẽ đồ thị) hoặc chế độ **Quiz** (nếu muốn làm bài kiểm tra).

### 2. Solve (Giải toán & Logic)
*   **Mục tiêu**: Hướng dẫn giải quyết các bài toán logic hoặc tự nhiên.
*   **Hành vi**: Trình bày giải pháp chi tiết theo từng bước khoa học (Step-by-step).

### 3. Quiz (Kiểm tra Kiến thức)
*   **Mục tiêu**: Tạo nhanh bộ câu hỏi trắc nghiệm tương tác gồm 3-5 câu hỏi.
*   **Hành vi**: Áp dụng quy tắc **JSON First** để xuất ra cấu trúc câu hỏi chính xác:
    ```json
    {
      "questions": [
        {
          "question": "Nội dung câu hỏi",
          "options": ["A", "B", "C", "D"],
          "answer": "Phương án đúng",
          "explanation": "Giải thích chi tiết"
        }
      ]
    }
    ```

### 4. Research (Nghiên cứu)
*   **Mục tiêu**: Tổng hợp báo cáo nghiên cứu quy mô.
*   **Hành vi**: Sử dụng ngôn ngữ học thuật, tiêu đề phân cấp chuẩn mực, bảng so sánh và sơ đồ Mermaid. Gợi ý chuyển về Chat nếu câu hỏi quá đơn giản.

### 5. Animator (Thiết kế Hoạt họa Động)
*   **Mục tiêu**: Trực quan hóa toán học và vật lý thông qua các cảnh vẽ hoạt họa 2D chạy theo thời gian thực $t$.
*   **Hành vi**: Tạo cấu trúc JSON mô tả tọa độ điểm, vector, đường tròn, hàm số vẽ đồ thị để gửi đến bộ dựng Math Scene Renderer:
    ```json
    {
      "title": "Tên cảnh",
      "equations": [{ "expr": "f(x)", "label": "Y", "color": "#hex" }],
      "objects": [
        { "type": "point", "x": "cos(t)", "y": "sin(t)", "color": "#hex" }
      ]
    }
    ```

### 6. Formula Analysis (Phân tích Đồ thị)
*   **Mục tiêu**: Phân tích toán học thuần túy.
*   **Hành vi**: Xác định tập xác định, sự biến thiên, tiệm cận, cực trị và ý nghĩa thực tế của phương trình.

---

## 4. Quy Tắc Sắt Đá & Định Dạng Toán Học (LaTeX & Math Formatting)

Để tránh lỗi biên dịch cú pháp toán học trên các thiết bị và đảm bảo hiển thị công thức đẹp mắt, tất cả AI Agent của AILearn đều phải tuân thủ nghiêm ngặt quy tắc định dạng LaTeX:

> [!IMPORTANT]
> **1. Quy tắc bao bọc LaTeX**:
> *   Dùng một ký tự `$` ở hai đầu đối với toán trên dòng (inline). *Ví dụ: $a^2 + b^2 = c^2$*
> *   Dùng hai ký tự `$$` ở hai đầu đối với toán hiển thị dạng khối (block). *Ví dụ: $$y = f(x)$$*
>
> **2. Tuyệt đối nghiêm cấm**:
> *   Không sử dụng ngoặc vuông hoặc tròn đi kèm gạch chéo: `\[ ... \]`, `\( ... \)`.
> *   Không sử dụng ngoặc vuông hay tròn đơn thuần cho công thức toán: `[ ... ]`, `( ... )`.
>
> **3. Cấu trúc đầu ra của phản hồi**:
> *   Tất cả phần giải thích/giới thiệu bằng tiếng Việt phải được xuất **TRƯỚC** khi viết các khối code đặc biệt (`animator`, `quiz`, `mermaid`). Không được để trống đầu dòng hoặc đưa mã code lên trước.

---

## 5. Luồng Dữ Liệu & Lưu Trữ (Database Sync)

Hội thoại của Tutor Agent được duy trì trạng thái đầy đủ nhờ hệ thống bảng cơ sở dữ liệu:

*   **`tutor_sessions`**: Lưu trữ các phiên học tập, bao gồm tiêu đề, chế độ học (`mode`), và liên kết với RAG project/document.
*   **`tutor_messages`**: Lưu trữ các tin nhắn chi tiết trong phiên, ghi nhận vai trò (`role`), nội dung hiển thị (`content`), các bước suy nghĩ nội bộ (`thinking`) và nguồn gốc tin nhắn (`source`: `cloud` hoặc `local`).
*   **Cơ chế RAG tự động**: Khi người dùng nhập tin nhắn, hệ thống tự động quét cú pháp `@` để chèn ngữ cảnh tài liệu từ thư mục được lựa chọn hoặc từ thư mục gốc, giúp AI trả lời cực kỳ chính xác theo tài liệu học tập của học sinh.
