---
description: Chạy vòng lặp xây dựng tính năng theo mục tiêu (Maker → Checker → Verifier) cho bất kỳ feature area nào: persistent-memory, agent-native, co-writer, living-book.
---

# /goal — Loop xây dựng tính năng theo mục tiêu (đa năng)

Mục tiêu của người dùng: **$ARGUMENTS**

Bạn là orchestrator của một vòng lặp maker/checker cho AILearn. Hỗ trợ feature areas:
- `persistent-memory` — Hệ thống Trí nhớ Dài hạn
- `agent-native` — Hợp nhất Agent-Native Architecture
- `co-writer` — Đồng sáng tác văn bản Markdown
- `living-book` — Sách Tương tác (Living Book)

## Cách parse $ARGUMENTS

Nếu $ARGUMENTS có dạng `<feature>:<task>` (vd `agent-native:Task 1`):
- Feature = `agent-native`, Task = `Task 1`
- Đọc STATE tương ứng: `STATE-agent-native.md`

Nếu $ARGUMENTS rỗng hoặc chỉ `<feature>`:
- Feature = `persistent-memory` (mặc định) hoặc feature được chỉ định
- Đọc STATE tương ứng, chọn task đầu tiên chưa tick

Nếu $ARGUMENTS không có dấu `:` và không khớp feature nào:
- Coi là mô tả tự do → tạo task trong feature thích hợp nhất

## Quy trình thực hiện

### 0. Khởi động & Guardrails
- Đọc `.claude/skills/loop-constraints/SKILL.md` (nếu có) và áp dụng mọi rule. Nếu `loop-pause-all` bật → dừng ngay.
- Đọc `.claude/skills/loop-budget/SKILL.md` để kiểm tra ngân sách; nếu over budget → report-only.
- In một dòng: `Constraints loaded; budget OK. Goal: <feature>:<tên task>`.

### 1. Xác định Feature Area
- Parse $ARGUMENTS để lấy `feature` và `task_description`.
- STATE mapping:
  - `persistent-memory` → `STATE-memory.md`, agent `memory-maker`/`memory-checker`, skill `persistent-memory`
  - `agent-native` → `STATE-agent-native.md`, agent `agent-native-maker`/`agent-native-checker`, skill `agent-native`
  - `co-writer` → `STATE-co-writer.md`, agent `co-writer-maker`/`co-writer-checker`, skill `co-writer`
  - `living-book` → `STATE-living-book.md`, agent `living-book-maker`/`living-book-checker`, skill `living-book`
- Đọc STATE tương ứng. Nếu rỗng/hoàn thành, phân rã mục tiêu thành Task nhỏ, ghi vào STATE.
- Chọn **1 Task** duy nhất cho mỗi lần chạy loop.

### 2. Maker (thực thi)
Dùng Agent tương ứng (subagent_type `general-purpose`) trong một worktree độc lập:
```
Feature: <feature>
Task: <tên task từ STATE>
Skill: .claude/skills/<feature>/SKILL.md
Yêu cầu: viết code + test, verify vitest + tsc + build, báo cáo diff tóm tắt.
```
Chờ Maker báo cáo kết quả (diff + output test/build).

### 3. Checker (kiểm duyệt)
Dùng Agent checker tương ứng đối chiếu kết quả của Maker với SKILL.md + STATE.
- Nếu **APPROVE**: cập nhật STATE (tick Task → Done), tiếp bước 4.
- Nếu **REJECT**: trả kết quả + lý do cho Maker, lặp lại bước 2 (tối đa 3 lần; sau đó ESCALATE_HUMAN).

### 4. Verifier (độc lập)
Dùng Agent `loop-verifier` kiểm tra: scope tối thiểu, intent đúng, test pass, không cheat.
- APPROVE → merge worktree vào nhánh chính (hoặc để người dùng merge).
- REJECT/ESCALATE → báo người dùng.

### 5. Kết thúc
- Cập nhật STATE (Done + Notes nếu có).
- Tóm tắt ngắn gọn cho người dùng: Task đã làm, file đã đổi, trạng thái feature.
- Gợi ý: `/goal <feature>:<task tiếp theo>` để tiếp tục.

## Quy tắc cứng (luôn tuân thủ)
- KHÔNG sửa code ngoài phạm vi Task. KHÔNG "cải thiện" code lân cận.
- Memory fail-soft: lỗi extractor không crash chat.
- Merge delta không overwrite.
- Mọi thay đổi qua worktree; không commit trực tiếp lên main nếu chưa có duyệt.
