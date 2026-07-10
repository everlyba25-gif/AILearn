---
name: living-book
description: >
  Sách Tương tác (Living Book) — multi-agent pipeline bien chat history + tai lieu
  thanh sach tuong tac voi 14 block types (quiz, flashcard, timeline, code, animation,
  concept graph) va per-page chat rieng biet. Tham khao DeepTutor book/ engine.
user_invocable: true
---

# SKILL.md - Quy ước xây dựng Living Book (Sách Tương tác)

## Bối cảnh (Context)
Guided Learning chi tao 3-5 the kien thuc. Can mo rong de he thong co the tong hop
lich su chat, tai lieu thanh cac cuon sach tuong tac voi nhieu block types va per-page chat.

## Quy tắc thực thi cốt lõi (Architecture Rules)

### 1. Multi-Agent Pipeline
- **Stage 1 — Ideation**: IdeationAgent nhan user_intent + KB context, de xuat outline (BookProposal)
- **Stage 2 — Source Exploration**: SourceExplorer tim kiem song song trong KB de lay tai lieu cho moi chapter
- **Stage 3 — Spine Synthesis**: SpineSynthesizer tao chapter tree + concept graph (Mermaid)
- **Stage 4 — Page Compilation**: BookCompiler compile tung page voi block generators

### 2. Data Models
- **Book**: id, title, description, status (draft/spine_ready/compiling/ready), chapter_count, page_count, knowledge_bases, language
- **Spine**: chapters (Chapter[]), concept_graph (nodes + edges)
- **Chapter**: id, title, learning_objectives, summary, content_type, order, page_ids
- **Page**: id, book_id, chapter_id, title, blocks, status (pending/compiling/ready), content_type, parent_page_id?
- **Block**: id, type, status (pending/ready), params, payload, error, metadata

### 3. 14 Block Types
| Type | Description |
|------|-------------|
| TEXT | Markdown text block |
| CALLOUT | Highlighted callout (info/warning/tip) |
| QUIZ | Multiple choice / fill-in-the-blank |
| FLASH_CARD | Front/back card for review |
| CODE | Code block with syntax highlighting |
| FIGURE | Image with caption |
| DEEP_DIVE | Expandable deep-dive section |
| ANIMATION | Math animation (Manim) |
| INTERACTIVE_DEMO | Interactive HTML/JS demo |
| TIMELINE | Chronological timeline |
| CONCEPT_GRAPH | Mermaid concept graph |
| SECTION | Section divider |
| USER_NOTE | User's own notes |
| PLACEHOLDER | Pending compilation |

### 4. Background Compilation
- Per-book async queue cho background pages
- Priority: page user dang mo (inline) > background pages
- Worker loop: queue.get() -> compile -> save -> queue next
- Auto-finalize khi tat ca pages Ready

### 5. Per-Page Chat
- Moi page co chat rieng, context chi gom page do (giong Guided Learning chat context rule)
- Block [NGU CANH TRANG ...] chen vao dau chat prompt
- Tai su dung /api/chat hien tai voi context block

### 6. Ke thua tu Guided Learning
- Ke thua MermaidRenderer, GuidedCard (co the tai dung cho FLASH_CARD, CONCEPT_GRAPH)
- Ke thua Chat context rule
- Ke thua document input components
