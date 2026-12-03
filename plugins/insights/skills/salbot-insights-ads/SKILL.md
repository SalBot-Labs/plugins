---
name: salbot-insights-ads
description: Báo cáo chi phí và kết quả quảng cáo Meta, canh trần ngân sách ngày, ad set vượt ngân sách, nợ thanh toán và tạm dừng/mở lại ad set có nhật ký từ kho SalBot Insights.
---

# Insights · Quảng cáo

Cần token quảng cáo trong kết nối. Lấy dữ liệu theo [hướng dẫn dữ liệu](../references/data.md) (`insights_sync` với `ads`), rồi `insights_ads_report`. Tiền ở đơn vị nhỏ nhất của tiền tệ (`decimals`); không gộp nhiều loại tiền, không cộng reach giữa ngày hay quảng cáo, không suy doanh thu từ inbox.

## Luật bảo vệ ngân sách

Lần đầu, cùng người dùng chốt luật bằng `insights_ads_rules`: trần chi tiêu ngày, ngưỡng % ngân sách ad set (alert ≤ approval ≤ pause), độ cũ tối đa của dữ liệu, giờ mở lại, ngày thanh toán và ngưỡng nợ, có cho tự tạm dừng không (`autoPause`). Có thể gợi ý từ dữ liệu, ví dụ trần = chi tiêu cao nhất 7 ngày × 1,2, nhưng chỉ lưu con số người dùng đồng ý.

## Kiểm tra và xử lý

1. `insights_sync` (`ads`) rồi `insights_ads_check`. `actionsBlocked` nghĩa là dữ liệu cũ: chỉ báo, không thay đổi gì.
2. `pauses` và `resumes` không có `blockedBy` và chưa `done` là việc được đề xuất. Khi `needsApproval`, hỏi người dùng trước; rồi `insights_ads_act` với các id đã duyệt. Plugin ghi nhật ký, đổi trạng thái và đọc lại từ Meta.
3. Chỉ mở lại ad set do chính plugin tạm dừng từ ngày trước và chưa ai sửa sau đó; `blockedBy` cho biết lý do không mở.
4. Kết quả `ambiguous` hoặc `failed`: không thử lại, báo người dùng kiểm tra trên Meta.

Báo cáo gồm tài khoản, ngày theo múi giờ tài khoản, cảnh báo theo mức, việc đã làm và đã xác minh, việc chờ duyệt. Kiểm tra định kỳ dùng Lịch của host khi người dùng muốn.
