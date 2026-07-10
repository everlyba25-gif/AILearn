---
name: persistent-memory
description: >
  Thiết kế & cài đặt Hệ thống Trí nhớ Dài hạn (Persistent Memory) cho AILearn:
  một "Bộ nhớ tiến hóa" chia sẻ xuyên suốt mọi tính năng (Chat, Solve, Animator...)
  và mọi TutorBot (Souls). Gồm 2 chiều: (A) Hồ sơ Người học (Profile) và
  (B) Tóm tắt Tiến độ (Summary). Tự động cập nhật sau mỗi phiên học qua một
  tiến trình trích xuất ngầm (LLM background extractor).
user_invocable: true
---

# SKILL.md - Quy ước xây dựng Hệ thống Trí nhớ Dài hạn (Persistent Memory)

## Bối cảnh (Context)
Trí nhớ hiện tại của app bị giới hạn trong từng phiên (session-scoped):
`src/lib/db.ts` chỉ lưu `tutor_sessions` + `tutor_messages`. Mỗi lần mở app mới,
gia sư "quên" hoàn toàn người học. Cần một Bộ nhớ tiến hóa (evolving memory) được
chia sẻ giữa mọi mode và mọi TutorBot, lưu dưới dạng JSON trong Postgres.

## Ràng buộc kiến trúc BẮT BUỘC (Architecture Rules)

1. **Một bảng, hai chiều (Two dimensions, one store):** Tạo bảng `user_memory`
   (`src/lib/db.ts` migration) với cột `data JSONB`. Một hàng = một `user_id`.
   Cột `data` chứa đúng 2 object con: `profile` (A) và `summary` (B).

2. **Chiều A — Profile (Identity & Preferences):** object `data.profile` PHẢI có:
   - `knowledge_level`: enum `'beginner' | 'intermediate' | 'expert'` — AI tự đánh
     giá từ độ khó câu hỏi. Mặc định `'beginner'`.
   - `learning_styles`: `string[]` — suy luận từ mode hay dùng (hay dùng
     `'animator'` → thiên trực quan; hay `'chat'`/deep-think → thiên phân tích).
   - `goals`: `string[]` — mục tiêu người dùng nêu ra.
   - `preferences`: `string[]` — phong cách giao tiếp (ngắn gọn / chi tiết / dùng
     tiếng Việt / thích ví dụ…).

3. **Chiều B — Summary (Learning Trajectory):** object `data.summary` PHẢI có:
   - `progress`: `string[]` — khái niệm đã nắm, quiz đã vượt qua.
   - `development`: `string` (hoặc `string[]`) — nhận thức phát triển theo thời gian.
   - `knowledge_map`: `string[]` — các topics đã khám phá.

4. **Cập nhật ngầm (Background extractor):** Vào cuối mỗi phiên học (khi stream
   chat/solve kết thúc, trong `src/app/api/chat/route.ts` và
   `src/app/api/deep-solve/route.ts` sau khi lưu assistant message), gọi hàm
   `updateUserMemory(userId, conversationText, mode, soulId)` (mới, server-only).
   Hàm này chạy một LLM pass với prompt (xem `EXTRACT_PROMPT` bên dưới), trích xuất
   delta, merge vào JSON cũ (KHÔNG ghi đè), và `UPDATE user_memory SET data = $1`.

5. **Tiêm vào System Prompt:** `buildSystemPrompt` (`src/services/ai.service.server.ts`)
   PHẢI đọc `user_memory` của `user_id` tương ứng và chèn một block
   `[TRÍ NHỚ NGƯỜI HỌC]` vào đầu prompt (Profile tóm tắt + Knowledge Map) để mọi
   TutorBot cùng một bộ nhớ. KHÔNG chèn toàn bộ Summary (giữ token thấp).

6. **Shared across features & TutorBots:** `user_memory` không phụ thuộc mode hay
   soul — cùng một `user_id` → cùng một JSON cho Chat/Solve/Animator và mọi Soul.

7. **Session-scoped tối thiểu:** Vì app chưa có auth, dùng `user_id = 1` (single
   learner mặc định). Cột `user_id` vẫn có sẵn để mở rộng đa người dùng sau này.
   Tránh hardcode giả định chỉ 1 user trong schema.

8. **Fail-soft:** Nếu DB/LLM extractor lỗi, session chat KHÔNG được crash — bọc
   trong try/catch, log warning, tiếp tục. Memory là phụ trợ, không phải blocker.

9. **Không duplicate state:** Tuyệt đối KHÔNG lưu profile/summary vào soul file
   (`souls/*.md`) hay vào `tutor_messages`. Chỉ một nguồn sự thật: `user_memory`.

## EXTRACT_PROMPT (dùng trong background extractor)
```
Bạn là trợ lý duy trì Bộ nhớ Người học. Nhận đoạn hội thoại, mode hiện tại,
TutorBot hiện tại, và JSON memory HIỆN TẠI. Hãy trích xuất các thay đổi MỚI và
trả về JSON hợp lệ (không markdown, không giải thích) theo schema:
{
  "profile": {
    "knowledge_level": "beginner|intermediate|expert|null",
    "learning_styles_add": ["..."],
    "goals_add": ["..."],
    "preferences_add": ["..."]
  },
  "summary": {
    "progress_add": ["..."],
    "development_note": "một câu về sự tiến bộ nhận thức",
    "knowledge_map_add": ["..."]
  }
}
Chỉ điền các trường có thông tin MỚI. Nếu không có gì mới, trả {} (rỗng).
NULL nghĩa là không chắc chắn, giữ nguyên giá trị cũ.
```

## Kế hoạch file (Maker phải tạo/sửa)
- `src/lib/db.ts` — thêm `CREATE TABLE IF NOT EXISTS user_memory (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 1 UNIQUE, data JSONB NOT NULL DEFAULT '{}'::jsonb, updated_at TIMESTAMPTZ DEFAULT NOW())`.
- `src/services/memory.service.ts` (MỚI, server-only) — `getUserMemory(userId)`,
  `updateUserMemory(userId, conversationText, mode, soulId)`, merge helper.
- `src/app/api/chat/route.ts` — gọi `updateUserMemory` sau khi lưu assistant message.
- `src/app/api/deep-solve/route.ts` — tương tự.
- `src/services/ai.service.server.ts` — `buildSystemPrompt` đọc memory, chèn block.
- `src/services/memory.service.test.ts` (MỚI) — vitest: merge helper, extract parse.

## Verification (Maker tự chạy)
1. `npx vitest run src/services/memory.service.test.ts` → PASS.
2. `npx tsc --noEmit` → không lỗi ở file memory.
3. `npm run build` → thành công (route /api/chat vẫn build).
4. Thủ công: chat 2 phiên, kiểm tra `SELECT data FROM user_memory` có tích lũy.
