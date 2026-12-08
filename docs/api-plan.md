# Kế hoạch API

Quyền trong bảng áp dụng khi triển khai nghiệp vụ. Skeleton trả `NOT_IMPLEMENTED` và HTTP 501 cho route đã khai báo. Đường dẫn chưa khai báo trong namespace API trả JSON 404.

| Method | Path | Quyền dự kiến | Mục đích | Trạng thái |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | Công khai | Kiểm tra tiến trình ứng dụng | 200, hoạt động |
| POST | `/api/auth/login` | Công khai | Đăng nhập bằng tài khoản được cấp | 501 |
| POST | `/api/auth/logout` | Giảng viên, quản trị | Kết thúc phiên | 501 |
| GET | `/api/auth/me` | Giảng viên, quản trị | Xem phiên hiện tại | 501 |
| GET | `/api/instructors` | Quản trị | Liệt kê tài khoản | 501 |
| POST | `/api/instructors` | Quản trị | Cấp tài khoản giảng viên | 501 |
| PATCH | `/api/instructors/:id` | Quản trị | Cập nhật trạng thái tài khoản | 501 |
| GET | `/api/subjects` | Công khai | Liệt kê môn học công khai | 501 |
| GET | `/api/lessons` | Công khai | Liệt kê bài học theo môn | 501 |
| GET | `/api/bridges` | Công khai, giảng viên, quản trị | Liệt kê cầu nối theo quyền | 501 |
| GET | `/api/bridges/:id` | Công khai, giảng viên, quản trị | Xem cầu nối theo quyền | 501 |
| POST | `/api/bridges` | Giảng viên | Tạo bản nháp | 501 |
| PATCH | `/api/bridges/:id` | Giảng viên sở hữu | Sửa bản nháp hoặc bản cần sửa | 501 |
| POST | `/api/bridges/:id/submit` | Giảng viên sở hữu | Gửi duyệt | 501 |
| POST | `/api/bridges/:id/reopen` | Giảng viên sở hữu | Chuyển bản đã đăng về bản nháp | 501 |
| POST | `/api/bridges/:id/resources` | Giảng viên sở hữu | Đính kèm PDF hoặc link hợp lệ vào bản đang soạn | 501 |
| GET | `/api/bridges/:id/resources/:resourceId/file` | Công khai, giảng viên, quản trị | Đọc PDF theo quyền và trạng thái | 501 |
| GET | `/api/reviews` | Quản trị | Liệt kê hàng chờ | 501 |
| GET | `/api/reviews/:id` | Quản trị | Xem nội dung chờ duyệt | 501 |
| POST | `/api/reviews/:id/approve` | Quản trị | Duyệt và công khai | 501 |
| POST | `/api/reviews/:id/request-changes` | Quản trị | Yêu cầu sửa kèm lí do | 501 |
| POST | `/api/reviews/:id/hide` | Quản trị | Ẩn cầu nối đã công khai | 501 |
| GET | `/api/feedback` | Quản trị | Xem phản hồi | 501 |
| POST | `/api/feedback` | Công khai | Gửi phản hồi về cầu nối đã công khai | 501 |
| GET | `/api/pilot/summary` | Quản trị | Xem tổng hợp pilot | 501 |
| POST | `/api/pilot/events` | Người tham gia tự nguyện | Ghi nhận thao tác có mục đích đánh giá | 501 |

Backend sẽ xác thực và kiểm tra vai trò, quyền sở hữu và trạng thái ở mỗi thao tác. Cầu nối, nguồn và PDF chỉ được đọc công khai khi cầu nối ở trạng thái `published`. PDF lưu ngoài `public/` và đi qua route được kiểm tra quyền. Chuyển trạng thái cần kiểm tra đồng thời trạng thái hiện tại và quyền thao tác. Bảo vệ cả trang demo nội bộ trước pilot.
