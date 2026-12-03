---
name: salbot-insights-inbox
description: Báo cáo inbox Fanpage (số tin, mức tương tác, SĐT khách để lại, hội thoại chờ trả lời) và đánh giá hội thoại tiêu cực, spam, ưu tiên chăm sóc từ kho SalBot Insights.
---

# Insights · Inbox

Lấy dữ liệu theo [hướng dẫn dữ liệu](../references/data.md) (`insights_sync` với `inbox`), rồi `insights_inbox_report` cho Page và kỳ (mặc định hôm nay).

- Mức tương tác dựa số tin khách gửi trong kỳ (ghost 0–1, light 2, warming 3–4, deep 5+), không phải chất lượng lead.
- SĐT là số khách tự viết, chưa chứng minh chuyển đổi. `started_from` (ads/comment) dựa thông báo của Meta trong tin, là gợi ý.
- `waiting` là hội thoại có tin cuối từ khách lâu hơn ngưỡng; `backlog` là chờ từ trước kỳ; `order_unclear` khi tin khách và tin Page cùng thời điểm.

Đánh giá hội thoại (mặc định những hội thoại trong kỳ chưa đánh giá hoặc đã có tin mới): đọc bằng `insights_thread` (chỉ đọc toàn bộ lịch sử khi người dùng muốn), quyết định negative, spam, priority, bước tiếp theo, rồi `insights_judge` với trích dẫn nguyên văn. Lịch sử dài thì đọc thêm bằng `before` và nói rõ khi chỉ dựa trên một phần.

Trả lời gồm Page, kỳ, độ đầy đủ của dữ liệu, việc cần xử lý trước kèm link hội thoại. Insights không gửi tin cho khách.
