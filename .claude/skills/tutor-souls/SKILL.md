# SKILL.md - Quy ước xây dựng tính năng Tutor Souls

## Bối cảnh
Người dùng cần tự định nghĩa tính cách gia sư của riêng họ thay vì dùng các tính cách fix cứng. Mỗi gia sư hoạt động như một thực thể độc lập.

## Quy tắc thực thi (Rules)
1. **Định dạng cấu trúc:** Các tính cách (Souls) phải được lưu trữ thành các file cấu hình rời (như `.json`). Mỗi file tối thiểu phải có: `id`, `name`, `system_prompt` (quy định tính cách), và `memory_path`.
2. **Nguyên tắc Cô lập (Isolation):** Không dùng chung một biến trạng thái toàn cục (global state) cho các gia sư. Mọi context hội thoại và ghi nhớ của gia sư A tuyệt đối không được rò rỉ sang gia sư B. Mỗi instance phải trỏ đến một `memory_path` riêng biệt.
3. **Mô hình Concurrency:** Ứng dụng phải hỗ trợ chạy nhiều instance của gia sư cùng lúc. Hãy chú ý xử lý bất đồng bộ (async/await) an toàn để tránh xung đột dữ liệu khi các gia sư đồng loạt phản hồi.
