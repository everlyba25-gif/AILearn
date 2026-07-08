# AILearn - Hệ Thống Học Tập Dẫn Dắt Thông Minh

AILearn là ứng dụng hỗ trợ học tập và giảng dạy thông minh được tối ưu hóa giao diện đa nền tảng, giúp giáo viên và học sinh chuyển đổi số tài liệu học tập, tự động phân tích kiến thức cốt lõi và tương tác học tập thông qua AI trợ lý.

---

## 🚀 Các Tính Năng Nổi Bật

### 1. Số hóa tài liệu thông minh (Document Parser)
*   Hỗ trợ đọc và chuyển đổi tài liệu **PDF, DOCX, XLSX, PPTX** sang định dạng Markdown.
*   **Trích xuất công thức Toán học:** Nhận diện và tự động chuyển đổi công thức phức tạp sang LaTeX chuẩn xác dạng inline (`$`) và block (`$$`).
*   **Trực quan hóa hình ảnh:** Tự động phát hiện và bổ sung thẻ mô tả hình ảnh, biểu đồ có trong tài liệu.
*   **Cơ chế dự phòng kép (Fallback):** Ưu tiên xử lý chất lượng cao thông qua Gemini API (Direct hoặc qua OpenRouter) và tự động fallback sang công cụ xử lý cục bộ `MarkItDown` nếu gặp sự cố quota/mạng.

### 2. Trình soạn thảo & Quản lý Kho tài liệu (Markdown Editor & File Explorer)
*   **Markdown Editor:** Tích hợp thanh công cụ mảnh gọn gàng kiểu Google Docs (sử dụng Milkdown Crepe) cố định phía trên, mở rộng tối đa vùng làm việc.
*   **File Explorer:** Hiển thị cây thư mục tài liệu trực quan, hỗ trợ chọn nhiều file đồng thời và gộp nội dung nạp trực tiếp vào khung soạn thảo.

### 3. Thẻ kiến thức dẫn dắt (Guided Learning Card)
*   Phân tích bài học và sinh tự động các thẻ kiến thức cốt lõi.
*   Hỗ trợ vẽ sơ đồ tư duy bằng **Mermaid** tự động định dạng và tránh lỗi cú pháp dấu ngoặc.
*   Hiển thị công thức toán học sắc nét dưới dạng Markdown + LaTeX.
*   Hộp thoại Chat chuyên biệt cho từng thẻ kiến thức hỗ trợ trả lời dựa trên ngữ cảnh riêng của thẻ.

---

## 🛠️ Công Nghệ Sử Dụng

*   **Frontend:** Next.js (TypeScript), React, Tailwind CSS, Lucide Icons.
*   **Markdown & Rich Render:** Milkdown Crepe, React-Markdown, Remark-GFM, Rehype-Katex (LaTeX render).
*   **Backend:** Python (FastAPI / Server cục bộ), MarkItDown.
*   **AI Engine:** Google Gemini Native API, OpenRouter API.

---

## ⚙️ Cấu Hình Hệ Thống

Tạo tệp `.env` tại thư mục gốc của dự án với các cấu hình mẫu sau:

```bash
DATABASE_URL=postgresql://localhost:5432/poledoc
FRONTEND_PORT=54323
BACKEND_PORT=9022

# Cấu hình API cho Document Parser (Gemini Native hoặc OpenRouter)
DOC_PARSER_PROVIDER=google
DOC_PARSER_API_KEY=your_gemini_api_key_here
DOC_PARSER_MODEL=gemini-2.5-pro # hoặc gemini-2.5-flash
DOC_PARSER_BASE_URL=https://generativelanguage.googleapis.com
```

---

## 🏃 Khởi Chạy Dự Án

Hệ thống cung cấp kịch bản tự động khởi chạy và tắt toàn bộ các dịch vụ thông qua script `run.sh` tại thư mục gốc:

### 1. Khởi động hệ thống
```bash
./run.sh --start
```
Lệnh này sẽ tự động bật Front-end (Next.js) và Back-end xử lý tài liệu chạy ngầm.

### 2. Dừng hệ thống
```bash
./run.sh --stop
```

---

## ⚠️ Lưu Ý Khi Đẩy Code Lên GitHub

Dự án có đi kèm các tệp mô hình cục bộ lớn (`.gguf` và `.task`) có dung lượng lên tới vài Gigabyte cũng như tệp cấu hình `.env` chứa thông tin nhạy cảm.

Hãy đảm bảo bạn đã loại bỏ các tệp tin này khỏi Git tracking bằng cách chạy lệnh dưới đây trước khi `push`:
```bash
# Bỏ theo dõi các tệp mô hình và tệp cấu hình (không xóa file trên máy)
git rm --cached public/models/*
git rm --cached .env

# Commit và đẩy code lên Github
git commit -m "chore: remove model assets and ignore large files"
git push -u origin main
```
