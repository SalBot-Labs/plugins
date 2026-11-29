---
name: salbot-meta
description: Thực hiện tác vụ Meta qua MCP khi cần quản lý Facebook Pages/Messenger, Instagram, Threads, quảng cáo, danh mục sản phẩm hoặc báo cáo kinh doanh.
---

# SalBot Meta

## Chọn luồng

Đọc description và input schema của các tool liên quan đang có trong phiên để chọn thao tác, điều kiện và tham số. Dùng cơ chế tìm tool của host nếu có; chỉ mở rộng tìm kiếm khi chưa tìm được thao tác phù hợp. Danh mục của phiên là nguồn xác định khả năng hiện có.

- **Page và Messenger:** dùng `meta_list_pages` khi cần xác định Page hoặc chưa nạp Page token. Khi trả lời inbox, đọc hội thoại đúng Page; conversation ID và recipient ID là hai loại khác nhau.
- **Instagram và Threads:** chọn đúng nền tảng và account ID. Threads dùng token riêng; Page ID không thay thế Instagram/Threads account ID.
- **Quảng cáo:** dùng `meta_list_ad_accounts` nếu chưa xác định tài khoản, tiền tệ hoặc múi giờ. Sửa trực tiếp cấp đối tượng được yêu cầu; chỉ dựng chuỗi campaign → ad set → ad khi cần tạo mới, tái sử dụng creative phù hợp.
- **Commerce, Conversions, báo cáo và biểu đồ:** chọn tool theo đối tượng và kết quả cần đạt. Đọc điều kiện riêng của tool về dữ liệu đầu vào, test code hoặc dịch vụ nhận dữ liệu.

## Thực hiện

Tận dụng ID và kết quả đã xác định trong phiên. Chỉ tra thêm hoặc hỏi khi còn thiếu thông tin làm thay đổi đối tượng hay tác động của thao tác. Health check/debug token dành cho chẩn đoán lỗi kết nối, không cần chạy trước mỗi tác vụ.

Phân biệt soạn nháp với đăng/gửi, tạo quảng cáo với bật chi tiêu. Làm trong phạm vi đã được giao; không hỏi lại việc đã rõ. Trước khi ghi ngân sách, đối chiếu tiền tệ và đơn vị của trường; budget và spend không nhất thiết dùng cùng đơn vị.

## Kết quả và lỗi

Ưu tiên JSON khi lấy ID hoặc tính toán. Đọc đủ trang cho phạm vi yêu cầu; giữ đúng ý nghĩa metric, không đổi views thành impressions hoặc ước tính thành kết quả thực tế.

Trả ID/link, trạng thái và phần chưa hoàn tất từ phản hồi thật. Khi ghi bị timeout, kiểm tra đối tượng đã tạo trước khi thử lại. Phân biệt lỗi token, quyền, giới hạn và dữ liệu theo phản hồi; khi cần đổi token, hướng dẫn cập nhật cấu hình kết nối của host và khởi động lại kết nối. Giữ token trong cấu hình riêng, không đưa vào chat hay tham số tool.
