---
name: web-search
description: Tra cứu web thời gian thực (DuckDuckGo/Jina Reader, fallback Tavily khi có khóa) khi câu hỏi cần thông tin mới, tin tức, số liệu hoặc định nghĩa có thể kiểm chứng.
requires_toolsets: ['web-search']
platforms: ['web', 'mobile']
---

# Web Search

Công cụ tra cứu web thời gian thực để bổ sung thông tin mới nhất / có thể kiểm chứng mà
kiến thức nền của bạn có thể đã lỗi thời hoặc không có.

## Khi nào sử dụng

Phát ra lệnh tìm kiếm khi người dùng hỏi về:
- Tin tức hoặc sự kiện **mới nhất** (tuần/năm nay, "gần đây", "hiện nay")
- Số liệu, thống kê, giá cả, tỷ giá, kết quả thi đấu **cập nhật**
- Định nghĩa, sản phẩm, công nghệ, nhân vật **mới ra mắt**
- Bất cứ điều gì bạn **không chắc chắn** hoặc có thể đã thay đổi theo thời gian

KHÔNG cần tìm kiếm với các câu hỏi lý thuyết, công thức, hoặc kiến thức học thuật ổn định
(mà bạn đã nắm vững).

## Cách kích hoạt

Khi cần, hãy phát ra khối lệnh sau (bằng tiếng Việt trong trường `query`):

```web_search
{"query": "nội dung cần tra cứu trên web"}
```

Ứng dụng sẽ thực hiện tìm kiếm, truy xuất nội dung từ các nguồn hàng đầu, và **tự động chèn
kết quả web vào tin nhắn tiếp theo** gửi cho bạn. Bạn KHÔNG cần tự gọi công cụ nào khác.

## Cách trả lời sau khi có kết quả web

1. Đọc kỹ nội dung được cung cấp trong phần `[KẾT QUẢ WEB]`.
2. Trả lời bằng tiếng Việt, súc tích, dựa trên nguồn.
3. **Trích dẫn nguồn** bằng cú pháp markdown link cho mỗi thông tin quan trọng:
   `[Tiêu đề nguồn](https://url-nguồn)`
4. Nếu kết quả web báo "không tìm thấy" hoặc rỗng, hãy nói rõ là không tra cứu được,
   và dùng kiến thức nền nếu phù hợp — **tuyệt đối không bịa đặt** thông tin hay URL.
5. Không lặp lại toàn bộ nội dung thô của nguồn; hãy tóm tắt và chọn lọc.

## Lưu ý

- Ưu tiên nguồn uy tín (trang chủ chính thức, báo lớn, tài liệu học thuật).
- Có thể tìm kiếm nhiều lần với các câu query khác nhau nếu cần làm rõ.
- Tuân thủ an toàn: không truy cập URL nội bộ/riêng tư; ứng dụng đã chặn các địa chỉ đó.
