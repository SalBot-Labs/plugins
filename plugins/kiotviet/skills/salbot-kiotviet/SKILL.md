---
name: salbot-kiotviet
description: Thực hiện tác vụ KiotViet qua MCP khi cần tra cứu hoặc quản lý hàng hóa, tồn kho, khách hàng, chứng từ, thanh toán và báo cáo cho Retail hoặc FnB.
---

# SalBot KiotViet

## Chọn luồng

Đọc description và input schema của các tool liên quan đang có trong phiên để chọn thao tác, điều kiện và tham số. Dùng cơ chế tìm tool của host nếu có; chỉ mở rộng tìm kiếm khi chưa tìm được thao tác phù hợp. Danh mục của phiên là nguồn xác định khả năng hiện có.

- **Gian hàng:** dùng `kiotviet_get_store` nếu chưa rõ gian hàng hoặc edition. Tool này chỉ đọc cấu hình, chưa xác nhận quyền API. Retail và FnB có thể dùng cùng tên tool nhưng schema khác nhau.
- **Hàng hóa và kho:** xác định chi nhánh, mã hàng, biến thể và đơn vị. Phân biệt tồn thực tế, hàng đã đặt, tồn khả dụng; phiếu đặt nhà cung cấp khác phiếu nhập kho.
- **Bán hàng và thanh toán:** chọn đúng khách hàng và loại chứng từ. Đơn hàng, hóa đơn và thu tiền là các nghiệp vụ riêng; đọc tác động của tùy chọn trước khi ghi.
- **Báo cáo và vận hành:** chọn nguồn dữ liệu theo câu hỏi: hóa đơn, trả hàng, sổ quỹ hoặc cấu hình. Đọc phạm vi của tool; chẳng hạn cập nhật thông tin hóa đơn điện tử không đồng nghĩa phát hành hóa đơn.

## Thực hiện

Tận dụng ID và kết quả đã xác định trong phiên. Chỉ tra thêm hoặc hỏi khi còn thiếu thông tin làm thay đổi đối tượng hay tác động của thao tác. Mỗi kết nối thuộc một gian hàng; giữ ID trong đúng kết nối đó.

Làm trong phạm vi đã được giao, không hỏi lại việc đã rõ. Khi sửa chứng từ, đọc dữ liệu hiện tại nếu chưa có; bảo toàn các dòng ngoài phạm vi sửa nếu API thay cả mảng. Dùng schema đúng edition, kể cả khi tool cho phép trường nâng cao.

## Kết quả và lỗi

`currentItem` là offset. Lọc đúng chi nhánh và kỳ ngày, lấy đủ trang trước khi kết luận tổng. Phân biệt doanh thu, tiền đã thu và dòng tiền; xét trạng thái hủy/trả hàng khi tổng hợp.

Trả mã/ID và trạng thái thật. Với đơn FnB trả UUID, dùng `kiotviet_get_order_by_uuid` để xác định kết quả; ảnh QR chưa chứng minh đã thanh toán. Khi ghi bị timeout, tra chứng từ trước khi thử lại. Phân biệt lỗi xác thực, quyền, dữ liệu và kết nối theo phản hồi; khi cần đổi thông tin xác thực, hướng dẫn cập nhật cấu hình kết nối của host và khởi động lại kết nối. Giữ secret trong cấu hình riêng, không đưa vào chat hay tham số tool.
