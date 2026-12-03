---
name: salbot-insights-content
description: Đánh giá hiệu quả bài viết Fanpage (người xem, lượt xem, hook, tương tác, chi phí quảng cáo gắn bài) và phân loại nội dung theo taxonomy của người dùng từ kho SalBot Insights.
---

# Insights · Nội dung

Lấy dữ liệu theo [hướng dẫn dữ liệu](../references/data.md) (`insights_sync` với `content`), rồi `insights_content_report` theo kỳ đăng bài.

- Số liệu là tổng lifetime tại lúc đọc (`counts_at`), không phải kết quả riêng trong kỳ. Bài cũ cần số mới thì đồng bộ với `sinceDays`.
- `viewers` là số người xem, `views` là lượt xem; cần quyền read_insights của Page, thiếu thì để trống. `hook` = video views / viewers, `engagement` = (reactions + comments + shares) / viewers; thiếu số không coi là 0.
- `adSpend` chỉ có khi kho có dữ liệu quảng cáo và Meta gắn quảng cáo với đúng bài.

Phân loại: thống nhất taxonomy với người dùng trước, đọc nội dung thật rồi `insights_label_post`; trường chưa đủ dữ kiện để null. Nhãn `stale` nghĩa là bài đã đổi.

Trả lời gồm Page, kỳ đăng, lúc đọc số liệu, bài nổi bật và bài kém kèm lý do từ số liệu.
