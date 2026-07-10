# STATE-co-writer.md - Tiến độ Xây dựng Co-Writer (Đồng sáng tác)

## Mục tiêu
Bổ sung không gian Đồng sáng tác (Co-Writer) — giao diện Markdown chia đôi màn hình
với surgical editing (chọn → rewrite/expand/shorten, xem diff, accept/reject),
tích hợp RAG context từ knowledge base, undo/redo, export Markdown.

## Quyết định kiến trúc đã chốt
- Tái sử dụng Milkdown (đã có từ Guided Learning) cho split-screen editor.
- Document storage: mỗi document một directory riêng với manifest.json (atomic writes).
- Surgical editing: chọn text → popover Action menu → gọi EditAgent API → stream response → diff view.
- Non-destructive: undo/redo stack, original + edited side-by-side.
- Export: Markdown download.

## Danh sách công việc (To-do)
- [x] **Task 1: Document Storage** — `src/services/co-writer-storage.service.ts`: CRUD documents với atomic write, list, preview (FsBackend injectable cho test).
- [x] **Task 2: EditAgent API** — `src/app/api/co-writer/edit/route.ts`: endpoint SSE nhận text + action (rewrite/shorten/expand) + source, stream `edited_text` chunks.
- [x] **Task 3: Co-Writer UI Page** — `src/app/co-writer/page.tsx`: split-screen Milkdown editor trái + preview/surgical phải, bridge API `documents` + `documents/[id]`.
- [x] **Task 4: Surgical Editing Component** — `src/components/co-writer/SurgicalEdit.tsx` + `src/lib/text-diff.ts`: chọn text → action menu → stream → diff view → accept/reject.
- [x] **Task 5: Undo/Redo & Export** — `src/lib/undo-redo.ts` + `src/lib/use-undo-redo.ts` + Export Markdown.
- [x] **Task 6: Navigation** — Nav link `/co-writer` ("✍️ Đồng sáng tác") trong `src/app/page.tsx`.

## Đang thực hiện (In Progress)
-

## Đã hoàn thành (Done)
- Task 1–6: Co-Writer feature hoàn thiện. Checker APPROVE, Verifier APPROVE (merge-ready).
- Tests: 32 passed (storage 12, edit 8, text-diff 4, undo-redo 6, client 2). tsc exit 0, eslint 0 errors.
- Build: routes `/co-writer`, `/api/co-writer/edit`, `/api/co-writer/documents`, `/api/co-writer/documents/[id]` compile; backward compat với `/guided`, `/web`, `/mobile`.
- Ghi chú: số test dự kiến 33 nhưng undo-redo thực tế 6 (không lỗi, chỉ sai số đếm). Lint warning `page.tsx:126` react-hooks/exhaustive-deps là pre-existing, không liên quan co-writer.


## Ghi chú (Notes)
- Tham khảo DeepTutor `deeptutor/co_writer/` (Python) → chuyển sang TypeScript.
- Document manifest: `{ id, title, content, created_at, updated_at }`.
- EditAgent dùng AI service hiện có (`src/services/ai.service.ts`).
- Surgical edit: giữ nguyên bản gốc, chỉ replace đoạn đã chọn sau khi user accept.
- Milkdown đã có trong project (`@milkdown/crepe`, `@milkdown/react`).
