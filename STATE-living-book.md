# STATE-living-book.md - Tiến độ Xây dựng Living Book (Sách Tương tác)

## Mục tiêu
Tiến hóa từ Guided Learning (3-5 cards) thành sách tương tác với multi-agent pipeline:
Ideation → Source Exploration → Spine Synthesis → Page Compilation. Hỗ trợ 14 block types
(TEXT, CALLOUT, QUIZ, FLASH_CARD, CODE, FIGURE, DEEP_DIVE, ANIMATION, INTERACTIVE_DEMO,
TIMELINE, CONCEPT_GRAPH, SECTION, USER_NOTE, PLACEHOLDER) và per-page chat riêng biệt.

## Quyết định kiến trúc đã chốt
- Multi-agent pipeline: IdeationAgent → SourceExplorer → SpineSynthesizer → BookCompiler.
- Storage: Book → Spine (chapters + concept graph) → Pages → Blocks.
- Per-page chat: context chỉ gồm page đó (giống Guided Learning chat context rule).
- Background compilation: queue cho background pages, priority cho page user đang xem.
- Kế thừa Guided Learning components (GuidedCard, GuidedWorkspace, MermaidRenderer).

## Danh sách công việc (To-do)
- [x] **Task 1: Book Models & Storage** — Tạo types/models cho Book, Spine, Chapter, Page, Block, BlockType. Tạo storage service CRUD.
- [x] **Task 2: Ideation Agent** — LLM agent gợi ý outline sách từ user intent + KB context.
- [x] **Task 3: Spine Synthesizer** — Tạo chapter tree + concept graph (Mermaid).
- [x] **Task 4: Book Compiler** — Compile từng page với block generators + background queue.
- [x] **Task 5: API Routes** — REST endpoints: create, confirm, compile, read books/pages/blocks.
- [x] **Task 6: UI Components** — Book library page, Book reader page, Block renderers.
- [x] **Task 7: Per-page Chat** — Mỗi page có chat riêng với context-limited.
- [x] **Task 8: Navigation** — Thêm nav cho Living Book trong layout/sidebar.

## Đang thực hiện (In Progress)
-

## Đã hoàn thành (Done)
- Task 1: Book Models & Storage — `book.models.ts` (14 BlockType), `book.storage.service.ts` (atomic file-based CRUD).
- Task 2: Ideation Agent — `ideation.agent.ts` (injectable LLM, JSON proposal parser).
- Task 3: Spine Synthesizer — `spine.synthesizer.ts` (chapter tree + Mermaid concept graph).
- Task 4: Book Compiler — `block.generators.ts` + `book.compiler.ts` (compilePage + priority queue).
- Task 5: API Routes — `src/app/api/living-book/**` (list/create, by-id, confirm/compile, pages, page-by-id).
- Task 6: UI Components — `src/app/living-book/page.tsx` (library), `src/app/living-book/[id]/page.tsx` (reader), `BlockRenderer.tsx`.
- Task 7: Per-page Chat — reader page chat, context-limited block `[NGỮ CẢNH TRANG ...]` reused from `/api/chat`.
- Task 8: Navigation — thêm link 📖 Sách tương tác vào header `src/app/page.tsx`.
- Tests: 27 new vitest tests (storage, ideation, spine, compiler/queue, engine, API). 152 total pass. tsc --noEmit clean, eslint clean (0 errors).

## Ghi chú (Notes)
- Tham khảo DeepTutor `deeptutor/book/` (Python) → chuyển sang TypeScript.
- Kế thừa MermaidRenderer, MarkdownRenderer từ Guided Learning; chat context rule từ `/api/chat`.
- Block types: 14 types đã định nghĩa đầy đủ; BlockRenderer render TEXT, CALLOUT, CODE, CONCEPT_GRAPH, FLASH_CARD, QUIZ, TIMELINE, USER_NOTE, SECTION, PLACEHOLDER, DEEP_DIVE, ANIMATION, INTERACTIVE_DEMO, FIGURE.
- LLM boundary injectable (`LlmGenerate`) ở IdeationAgent & BookCompiler → testable không cần API key.
- Build: `next build` passes (verified bằng overlay vào main repo vì Turbopack worktree workspace-root quirk).
- Chưa làm: SourceExplorer (Stage 2) — pipeline hiện dùng KB context truyền vào Ideation thay vì parallel explore.

## Ghi chú (Notes)
- Tham khảo DeepTutor `deeptutor/book/` (Python) → chuyển sang TypeScript.
- Kế thừa Mermaid rendering từ Guided Learning.
- Block types: bắt đầu với subset (TEXT, CALLOUT, QUIZ, FLASH_CARD, CODE, CONCEPT_GRAPH),
  mở rộng dần lên 14 types.
- Per-page chat reuse chat API hiện có (`/api/chat` với context block).
