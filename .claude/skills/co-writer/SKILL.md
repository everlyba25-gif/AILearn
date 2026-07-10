---
name: co-writer
description: >
  Đồng sáng tác văn bản Markdown với split-screen editor, surgical editing
  (chọn -> rewrite/expand/shorten), diff preview accept/reject, undo/redo,
  tích hợp RAG context. Tham khảo DeepTutor deeptutor/co_writer/.
user_invocable: true
---

# SKILL.md - Quy ước xây dựng Co-Writer (Đồng sáng tác)

## Bối cảnh (Context)
AILearn hiện chưa có công cụ soạn thảo tài liệu. Cần bổ sung giao diện Markdown
chia đôi màn hình với tính năng "chỉnh sửa phẫu thuật" (surgical editing):
chọn đoạn văn bản -> AI viết lại/mở rộng/thu gọn -> xem diff -> accept/reject.

## Quy tắc thực thi cốt lõi (Architecture Rules)

### 1. Document Storage
- Moi document luu trong directory rieng voi manifest.json (id, title, content, created_at, updated_at)
- Atomic writes: write temp -> fsync -> rename
- CRUD day du: create (UUID 12 hex), load, update, delete, list (sorted by updated_at)
- Preview: first 160 chars, title tu first heading, fallback "Untitled draft"

### 2. EditAgent API
- POST endpoint: { text, instruction, action: rewrite|shorten|expand, source?: rag|web, kb_name? }
- Goi LLM, stream response (SSE cho diff preview real-time)
- Response: { edited_text, operation_id }
- Luu lich su operation cho React Edit undo

### 3. Surgical Editing Flow
- User chon text -> popover Action menu (Rewrite/Shorten/Expand)
- Goi EditAgent -> stream response -> diff view (original vs edited, highlight changes)
- User Accept -> replace selection. Reject -> giu nguyen
- Moi operation ghi vao undo stack

### 4. UI Components
- Split-screen: Milkdown editor (trai) + Preview (phai)
- SurgicalEdit: idle -> editing -> preview -> accepted/rejected
- DiffView: side-by-side, green additions, red removals
- States: loading (spinner), empty ("Select text to edit"), error (message + retry)

### 5. Rang buoc
- Tai su dung Milkdown da co
- Non-destructive: undo/redo stack
- Contextual: RAG context tu knowledge base
- Export: download Markdown file
