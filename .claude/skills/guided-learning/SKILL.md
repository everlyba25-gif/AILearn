# SKILL.md - Quy ước xây dựng Guided Learning

## Bối cảnh
Người dùng di động gặp khó khăn khi đọc tài liệu dài. Tính năng này nhằm chia nhỏ tài liệu thành các thẻ học tập trực quan.

## Quy tắc thực thi (Rules)
1. **Thiết kế Mobile-first:** Các thẻ kiến thức (Cards) phải lướt được mượt mà trên màn hình di động (ví dụ: dùng swipe hoặc scroll dọc). Text phải ngắn gọn, dễ đọc.
2. **Sử dụng Mermaid:** Mọi sơ đồ minh họa cho điểm kiến thức phải được sinh ra bằng cú pháp Mermaid.js và render trực tiếp trên UI.
3. **Ngữ cảnh Chat (Chat Context):** Khi người dùng bấm "Chat" ở dưới một thẻ kiến thức cụ thể, context gửi đến LLM CHỈ được bao gồm đoạn kiến thức của thẻ đó, không bao gồm toàn bộ tài liệu để tránh lan man.
4. **Sử dụng Milkdown (milkdown.dev):** sử dụng trong markdown edit.
5. **Không dùng thư viện thừa:** Sử dụng các component UI hiện có của dự án, không tự ý cài thêm các thư viện bên thứ 3 ngoài Mermaid và Milkdown.
