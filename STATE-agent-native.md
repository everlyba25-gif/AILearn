# STATE-agent-native.md - Tiến độ Hợp nhất Agent-Native Architecture

## Mục tiêu
Thay thế 6 chế độ học riêng biệt (Chat, Solve, Quiz, Research, Animator, Deep Solve)
bằng một vòng lặp tác tử (agent loop) duy nhất với 2 layer: **Tool Registry** (RAG,
web_search, reason, brainstorm...) và **Capability Registry** (chat, deep_solve,
deep_question, research, visualize, quiz). Người học chỉ đổi mục tiêu, không đổi engine.

## Quyết định kiến trúc đã chốt
- Tool Registry: singleton pattern, mỗi tool có schema định nghĩa params + return type.
- Capability Registry: mỗi capability định nghĩa stages pipeline + system prompt.
- UnifiedContext: xuyên suốt tất cả capabilities (session_id, messages, enabled_tools,
  knowledge_bases, language).
- Progressive Disclosure: skills chỉ nạp metadata ở Level 0, nội dung đầy đủ khi cần.
- Kế thừa ModeSelector UI hiện tại, dần chuyển sang capability selector.

## Danh sách công việc (To-do)
- [x] **Task 1: Tool Registry** — Tạo `src/services/tool-registry.service.ts`: interface BaseTool, ToolRegistry class (register, get, list, buildPromptText). ✅ Done 2026-07-10 (11/11 vitest pass, tsc 0 err, eslint 0 err; Checker APPROVE).
- [x] **Task 2: Capability Registry** — Tạo `src/services/capability-registry.service.ts`: interface BaseCapability, CapabilityRegistry class với stage pipeline. ✅ Done 2026-07-10 (12/12 vitest pass, tsc 0 err, eslint 0 err; Checker APPROVE).
- [x] **Task 3: UnifiedContext** — Tạo `src/lib/unified-context.ts`: dataclass chứa session_id, messages, enabled_tools, knowledge_bases, language, config_overrides. ✅ Done 2026-07-10 (6/6 vitest pass, tsc 0 err, eslint 0 err; Checker APPROVE).
- [x] **Task 4: Update ModeSelector** — Sửa `src/components/chat/ModeSelector.tsx` dùng capability registry + progressive disclosure (`resolveModes`, `ResolvedMode`). ✅ Done 2026-07-10 + test `ModeSelector.modes.test.ts` (3/3 pass, tsc 0 err, eslint 0 err; Checker APPROVE).
- [x] **Task 5: Chat orchestration** — Refactor dispatch mode→system-prompt từ hardcoded `STUDY_MODE_PROMPTS` (trong `ai.service.server.ts`) sang Capability Registry. Tạo `src/services/study-capabilities.service.ts` tự register 6 study modes + `deep_solve` vào registry; `buildSystemPrompt` gọi `getStudyModePrompt(mode)` (ưu tiên registry, fallback seed map → chat prompt, không bao giờ gãy chat). ✅ Done 2026-07-10 (test `study-capabilities.service.test.ts` 14/14 pass, full vitest 93 pass, tsc 0 err, eslint 0 err, `next build` exit 0; Checker APPROVE).
- [x] **Task 6: Tests** — `src/services/tool-registry.service.test.ts` (11/11), `src/services/capability-registry.service.test.ts` (12/12), `src/lib/unified-context.test.ts` (6/6), `ModeSelector.modes.test.ts` (3/3), `study-capabilities.service.test.ts` (14/14) vitest. ✅ Done 2026-07-10 (Checker APPROVE).

## Đang thực hiện (In Progress)
-

## Đã hoàn thành (Done)
- **2026-07-10**: Toàn bộ 6 task (Tool Registry, Capability Registry, UnifiedContext, ModeSelector, Chat orchestration, Tests) hoàn tất. 40/40 test scope agent-native pass, full vitest 93 pass, tsc 0 err, eslint 0 err, `next build` exit 0.
- Lưu ý: `next lint` CLI wrapper bị lỗi trong env này ("Invalid project directory: .../lint") — không liên quan code; đã verify bằng `npx eslint` trực tiếp (0 err). Build từng fail do symlink hỏng `backend/venv/bin/𝜋thon` (artifact local gitignored, không tracked) — đã sửa symlink để build pass; không đổi file tracked.


## Ghi chú (Notes)
- Tham khảo DeepTutor `deeptutor/core/` và `deeptutor/runtime/registry/`.
- Tool schema bắt buộc có `name`, `description`, `parameters` (JSON Schema).
- Capability stage là async pipeline, mỗi stage nhận/gửi stream events.
- KHÔNG phá vỡ chat hiện tại — song song tồn tại cho đến khi migration hoàn tất.
