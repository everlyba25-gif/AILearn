# STATE.md - Tiến độ Tính năng Xử lý SKILLs

## Mục tiêu
Hệ thống kỹ năng (Skills System) không chỉ là một tập hợp các câu lệnh (prompts) tĩnh, mà đóng vai trò là bộ nhớ quy trình (Procedural Memory). Nếu MEMORY.md lưu trữ sự kiện và dữ kiện (những gì đã xảy ra), thì Skills lưu trữ cách thức thực hiện một công việc.
## Danh sách công việc (To-do)
- [ ] **Task 1: Cấu trúc & Phân tích (Structure & Storage):** Viết logic quét thư mục `./skills/` (và các thư mục con theo danh mục). Tích hợp bộ phân tích (parser) đọc YAML Frontmatter và nội dung Markdown của tệp `SKILL.md` theo tiêu chuẩn `agentskills.io`.
- [ ] **Task 2: Cơ chế Tiết lộ Lũy tiến (Progressive Disclosure) - Level 0:** Tối ưu hóa System Prompt để CHỈ nạp metadata (tên, mô tả ngắn, danh mục) của toàn bộ kỹ năng.
- [ ] **Task 3: Phát triển Tools (Level 1 & Level 2):** Xây dựng công cụ (tool/connector) `read_skill` để nạp nội dung `SKILL.md` và `read_skill_file` để nạp các tệp phụ trợ (trong thư mục `scripts/`, `templates/`, `references/`) khi Agent cần.
- [ ] **Task 4: Logic Kích hoạt (Triggering):** Lập trình bộ xử lý cho các cơ chế: đối chiếu ngôn ngữ tự nhiên (NLP matching), và logic ẩn/hiện kỹ năng dựa trên điều kiện YAML (`platforms`, `requires_toolsets`, `fallback_for_toolsets`).
## Đang thực hiện (In Progress)

## Đã hoàn thành (Done)

