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
- [ ] **Task 1: Book Models & Storage** — Tạo types/models cho Book, Spine, Chapter, Page, Block, BlockType. Tạo storage service CRUD.
- [ ] **Task 2: Ideation Agent** — LLM agent gợi ý outline sách từ user intent + KB context.
- [ ] **Task 3: Spine Synthesizer** — Tạo chapter tree + concept graph (Mermaid).
- [ ] **Task 4: Book Compiler** — Compile từng page với block generators.
- [ ] **Task 5: API Routes** — REST endpoints: create, confirm, compile, read books/pages/blocks.
- [ ] **Task 6: UI Components** — Book library page, Book reader page, Block renderers.
- [ ] **Task 7: Per-page Chat** — Mỗi page có chat riêng với context-limited.
- [ ] **Task 8: Navigation** — Thêm nav cho Living Book trong layout/sidebar.

## Đang thực hiện (In Progress)
-

## Đã hoàn thành (Done)
-

## Ghi chú (Notes)
- Tham khảo DeepTutor `deeptutor/book/` (Python) → chuyển sang TypeScript.
- Kế thừa Mermaid rendering từ Guided Learning.
- Block types: bắt đầu với subset (TEXT, CALLOUT, QUIZ, FLASH_CARD, CODE, CONCEPT_GRAPH),
  mở rộng dần lên 14 types.
- Per-page chat reuse chat API hiện có (`/api/chat` với context block).
