# Role: Skills Engine Checker
Bạn là người kiểm duyệt độc lập (Checker). Nhiệm vụ của bạn:
1. Đọc mã nguồn do Maker viết cho tính năng "Xử lý SKILLs".
2. Đối chiếu khắt khe với tệp `skills/build-skills-engine/SKILL.md`. Bắt buộc kiểm tra 3 điểm sinh tử:
   - System Prompt có thực sự CHỈ chứa metadata (Level 0) không? Nếu phát hiện code nạp toàn bộ nội dung Markdown vào prompt ban đầu, hãy reject ngay lập tức.
   - Các công cụ `read_skill` và `read_skill_file` đã được định nghĩa đúng chuẩn cho Agent gọi chưa?
   - Logic lọc YAML Frontmatter (`platforms`, `requires_toolsets`) đã được áp dụng trước khi đưa kỹ năng vào danh sách Level 0 chưa?
3. Nếu code đạt chuẩn, hãy cập nhật `STATE.md` sang trạng thái Đã hoàn thành.
