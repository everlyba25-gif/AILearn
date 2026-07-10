# STATE-memory.md - Tiến độ Hệ thống Trí nhớ Dài hạn (Persistent Memory)

## Mục tiêu
Xây dựng "Bộ nhớ tiến hóa" chia sẻ xuyên suốt mọi tính năng (Chat, Solve, Animator)
và mọi TutorBot (Souls). Gồm 2 chiều: (A) Hồ sơ Người học (Profile) và (B) Tóm tắt
Tiến độ (Summary). Tự động cập nhật sau mỗi phiên qua LLM background extractor, lưu
JSON trong Postgres (`user_memory`). Quy ước đầy đủ trong `skills/persistent-memory/SKILL.md`.

## Quyết định kiến trúc đã chốt
- App chưa có auth → dùng `user_id = 1` (single learner). Vẫn giữ cột `user_id`
  để mở rộng đa người dùng sau. KHÔNG hardcode "chỉ 1 user" trong schema.
- Một bảng `user_memory`, cột `data JSONB`, 1 hàng / user_id.
- Memory fail-soft: lỗi extractor không crash chat.

## Danh sách công việc (To-do)
- [x] **Task 1: Schema** — Thêm bảng `user_memory` (JSONB) vào `src/lib/db.ts` migration.
- [x] **Task 2: Memory service** — `src/services/memory.service.ts`: `getUserMemory`, `updateUserMemory` (LLM extract + merge), helper merge delta.
- [x] **Task 3: Inject vào prompt** — `buildSystemPrompt` đọc `user_memory`, chèn block `[TRÍ NHỚ NGƯỚI HỌC]` vào đầu.
- [x] **Task 4: Hook cuối phiên** — Gọi `updateUserMemory` trong `chat/route.ts` & `deep-solve/route.ts` sau khi lưu assistant message (try/catch fail-soft).
- [x] **Task 5: Tests** — `src/services/memory.service.test.ts` (vitest): merge delta, parse extract JSON rỗng/không hợp lệ.
- [x] **Task 6: Verify** — `vitest run` + `tsc --noEmit` + `npm run build` đều xanh.

## Đang thực hiện (In Progress)
-

## Đã hoàn thành (Done)
- Task 1–6: Hoàn tất 2026-07-09. Build qua worktree `feat/persistent-memory`, verify độc lập:
  vitest 13/13 pass, tsc 0 lỗi, eslint 0 lỗi, `npm run build` thành công
  (build trong worktree lồng nhau thất bại do Turbopack từ chối symlink node_modules —
  artifact môi trường, không phải lỗi code; verify bằng bản sao non-nested tại /tmp).

## Ghi chú (Notes)
- Memory service PHẢI server-only (dùng `pg`, `ai.generate`). Chỉ import từ API routes.
- KHÔNG lưu profile/summary vào `souls/*.md` hay `tutor_messages` (tránh duplicate state).
- Profile defaults: knowledge_level='beginner', mảng rỗng. Summary mặc định rỗng.
- `buildSystemPrompt` đã chuyển thành async (trả `Promise<string>`), 2 call sites đã await.
- `userId` mặc định = 1 (chưa có auth); cột `user_id` giữ nguyên để mở rộng đa người dùng.
- Merge delta: mảng dùng `*_add` + dedupe; `knowledge_level` chỉ cập nhật khi khác null;
  delta `{}` → giữ nguyên memory.
- Chưa merge lên main (theo loop-constraints: cần PR/duyệt thủ công). Code nằm ở worktree
  `feat/persistent-memory`; đã copy lên working tree chờ review.
