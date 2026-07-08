# STATE.md - Tiến độ tính năng Guided Learning

## Mục tiêu
Biến tài liệu tải lên thành hành trình học tập trực quan (3-5 điểm kiến thức) dành cho người dùng di động, tích hợp sơ đồ Mermaid và Chat theo ngữ cảnh.

## Danh sách công việc (To-do)
- [x] **Task 1: AI Analysis Logic:** Xây dựng hàm xử lý tài liệu đầu vào, gọi LLM để trích xuất và chia thành 3-5 điểm kiến thức cốt lõi.
- [x] **Task 2: UI/UX Cards:** Tạo component thẻ (Card) trực quan hiển thị từng điểm kiến thức (hỗ trợ mobile-first).
- [x] **Task 3: Tích hợp Mermaid:** Cấu hình thư viện để render sơ đồ Mermaid bên trong mỗi thẻ kiến thức.
- [x] **Task 4: Contextual Chat:** Tích hợp nút Chat dưới mỗi thẻ, đảm bảo truyền đúng ngữ cảnh (context) của thẻ đó vào luồng hội thoại.
## Đang thực hiện (In Progress)

Tất cả các Task (1–8) đã hoàn thành.


## Đã hoàn thành (Done)
- **Task 1: AI Analysis Logic** — `ai.service.ts`: `analyzeDocument` + `GuidedKnowledgePoint`/`GuidedAnalysis` + `synthesizeMockAnalysis` (fallback không cần API key). Route `/api/guided/analyze` đã thêm.
- **Task 2: UI/UX Cards** — `src/components/guided/GuidedCard.tsx` + `src/app/guided/page.tsx` dùng shell `.app-container` / `.scroll-area`, full-width, text ngắn gọn, touch targets đủ lớn.
- **Task 3: Tích hợp Mermaid** — `GuidedCard` render `point.mermaid` qua `MermaidRenderer` có sẵn; xử lý lỗi/empty gracefully.
- **Task 4: Contextual Chat** — `GuidedCard` gửi `cardContext` chỉ của thẻ đó → `/api/chat` → `chatWithTutorStream` chèn block `[NGỮ CẢNH THẺ KIẾN THỨC ...]`. Navigation "Học dẫn dắt" đã thêm ở `page.tsx` và `web/page.tsx`.
- **Task 5: Sửa UI Guided Learning** — `web/page.tsx`: khi `showGuided`, `<main className="web-main">` có `style={{ position: 'relative', gridColumn: '2 / 4' }}` nên chiếm panel giữa + phải; panel trái `.web-sidebar` vẫn giữ; header đổi tên thành "Học tập dẫn dắt".
- **Task 6: UI/UX tài liệu cần phân tích** — `GuidedDocumentInput.tsx` + `MarkdownEditor.tsx` (Milkdown) cho nhập markdown; phần chọn tài liệu từ kho cho phép chọn 1 thư mục, 1 hoặc nhiều tập tin.
- **Task 7: Sửa URL truy cập chức năng** — phiên bản web dùng route `/web` (không còn `/guided`), tích hợp `GuidedWorkspace` trực tiếp trong `web/page.tsx`.
- **Task 8: Sửa UI/UX cho mobile** — `src/app/mobile/page.tsx` đã tích hợp các chức năng Guided Learning với thiết kế phù hợp mobile.
