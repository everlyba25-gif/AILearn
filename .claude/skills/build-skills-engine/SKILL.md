# SKILL.md - Hướng dẫn xây dựng Hệ thống Xử lý Kỹ năng (SKILLs)

## Bối cảnh
Cần xây dựng một hệ thống xử lý các tệp kỹ năng (skills) sao cho tối ưu hóa bộ nhớ ngữ cảnh (context window) và giảm chi phí Token, đồng thời tuân thủ tiêu chuẩn mở `agentskills.io`. 

## Quy tắc thực thi cốt lõi (Rules)
1. **Kiến trúc Lưu trữ:** Tất cả kỹ năng phải được quét từ `./skills/<skill-name>/SKILL.md`. Bắt buộc phải parse được YAML Frontmatter ở đầu mỗi file.
2. **Quản lý Ngữ cảnh Khắt khe (Progressive Disclosure):** Tuyệt đối KHÔNG nạp toàn bộ nội dung kỹ năng vào System Prompt ban đầu. System prompt chỉ được chứa Level 0 (tên, mô tả ngắn, danh mục) để giữ lượng token ở mức ~600 tokens cho 50 skills.
3. **Công cụ (Tools):** Phải expose (cung cấp) 2 function/tools cho LLM gọi: `read_skill` và `read_skill_file`.
4. **Logic Kích hoạt Điều kiện:** Khi nạp danh sách Level 0, mã nguồn phải kiểm tra các điều kiện trong YAML (`platforms`, `requires_toolsets`). Nếu môi trường không đáp ứng, kỹ năng đó KHÔNG được đưa vào danh sách Level 0.
