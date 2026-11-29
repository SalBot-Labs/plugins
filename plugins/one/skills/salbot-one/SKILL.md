---
name: salbot-one
description: Làm việc với các ứng dụng người dùng đã kết nối qua SalBot One, như tệp, thư mục, email, lịch, tài liệu và thiết kế; tìm và dùng công cụ theo dịch vụ thực tế có trong phiên.
---

# SalBot One

## Chọn luồng

Chọn đúng kết nối theo tên tài khoản và MCP namespace do host cung cấp. Nếu có nhiều tài khoản mà yêu cầu chưa rõ, hỏi trước khi đọc dữ liệu; không gọi thử tất cả tài khoản để đoán. Không tự đổi sang tài khoản khác khi một kết nối lỗi.

Đọc description và input schema của tool đang có. Dùng công cụ tìm action của MCP để tìm đúng thao tác cho dịch vụ được yêu cầu; chỉ liệt kê kết nối khi cần xác định tài khoản/dịch vụ hoặc thiếu ID. Giữ lại ID và schema đã tìm được để tránh tra lại. Không giả định dịch vụ nào cũng đã được kết nối hay có quyền ghi.

## Thực hiện

Dùng đúng integration/connection ID cho từng thao tác. Phân biệt thư mục gốc với mọi tệp trong tài khoản, đọc đủ trang cho phạm vi được yêu cầu. Không yêu cầu người dùng dán token vào chat; khi thiếu kết nối, hướng dẫn đăng nhập hoặc cấu hình trong host.

Thực hiện trong phạm vi đã được giao. Phân biệt soạn nháp với gửi/đăng và đọc với sửa/xóa. Chỉ hỏi thêm khi còn thiếu thông tin ảnh hưởng đến đối tượng hay tác động của thao tác.

## Kết quả và lỗi

Báo kết quả, ID hoặc link từ phản hồi thật. Không coi việc gọi tool thành công là thao tác bên dịch vụ đã hoàn tất: kiểm tra trạng thái trả về. Khi thao tác ghi bị timeout, kiểm tra đối tượng trước khi thử lại. Lỗi quyền hoặc phiên đăng nhập cần người dùng kết nối lại đúng tài khoản; lỗi tạm thời không phải lý do đổi tài khoản.
