# SKILL.md - Quy ước xây dựng tính năng Deep Solve

## Bối cảnh
Chế độ "Solve" cũ (Step-by-step) không đủ khả năng xử lý bài toán khó. Cần nâng cấp thành "Deep Solve" áp dụng luồng xử lý đa tác nhân (Multi-agent problem solving).

## Quy tắc thực thi cốt lõi (Rules)
1. **Kiến trúc chu trình (Pipeline):** Mã nguồn phải định nghĩa rõ 4 bước tuần tự: Lập kế hoạch (Plan) -> Điều tra (Investigate) -> Giải quyết (Solve) -> Xác minh (Verify).
2. **Tính minh bạch (Citations):** Tại MỖI bước trong chu trình, cấu trúc dữ liệu trả về bắt buộc phải chứa nguồn tài liệu trích dẫn tương ứng với bước đó. 
3. **Tính nhất quán UI:** Tái sử dụng các component hiện có để hiển thị tiến trình 4 bước cho người dùng một cách trực quan, không phá vỡ layout hiện tại.
