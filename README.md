# Learning Bridge · Skeleton Phase 1

Learning Bridge giúp người học theo kịp bài khi chưa tiếp cận được tài liệu chính. Mỗi **Cầu nối học liệu** chỉ ra nguồn thay thế, trang hoặc mục cần đọc, mức đáp ứng của từng nguồn và phần cần học bổ sung.

## Chạy trên Windows

Cần Node.js **24 LTS** kèm npm. Mở PowerShell ở thư mục gốc.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd run dev
```

Mở [localhost:3000](http://localhost:3000/). Dùng `npm.cmd start` để chạy thường. Port mặc định là 3000. Có thể đặt `$env:PORT = '3100'` hoặc tạo `.env` dựa trên `.env.example`.

Express phục vụ HTML, CSS, JavaScript ES modules và API cùng origin. MySQL dự kiến được bổ sung sau khi chốt mô hình dữ liệu.

## Xem demo

| Vai trò | Điểm vào |
| --- | --- |
| Người học | [Danh sách môn](http://localhost:3000/learner/subjects.html), [cầu nối về con trỏ](http://localhost:3000/learner/bridge-detail.html?bridge=pointers) |
| Giảng viên | [Bảng điều khiển](http://localhost:3000/instructor/dashboard.html), [form biên soạn](http://localhost:3000/instructor/bridge-editor.html) |
| Quản trị | [Bảng điều khiển](http://localhost:3000/admin/dashboard.html), [xét duyệt mẫu](http://localhost:3000/admin/review-detail.html?bridge=functions-review) |
| Đăng nhập | [Form minh họa và lối vào demo](http://localhost:3000/auth/login.html) |
| API | [Health](http://localhost:3000/api/health) |

**Đang hoạt động** · Điều hướng, danh sách và chi tiết cầu nối công khai, bài tự kiểm tra có giải thích tức thì, các màn hình nội bộ với dữ liệu mẫu và health endpoint.

**Chưa triển khai** · MySQL, xác thực, lưu nội dung, upload, xét duyệt, gửi phản hồi và thu thập số liệu. Endpoint nghiệp vụ khai báo trả 501. Frontend đọc mock trực tiếp.

Đây là bản khung để review trước pilot. Giao diện giảng viên và quản trị hiện truy cập công khai. Cần bảo vệ các trang và API nội bộ trước khi đưa vào thử nghiệm với người dùng thật.

## Tài liệu triển khai

- [Phạm vi Phase 1](docs/phase-1-scope.md)
- [Quy trình theo vai trò](docs/workflows.md)
- [Mô hình dữ liệu](docs/data-model-draft.md)
- [Kế hoạch API](docs/api-plan.md)
- [Kế hoạch pilot](docs/pilot-plan.md)
- [Lộ trình triển khai](docs/implementation-roadmap.md)

Bước tiếp theo là chốt mô hình dữ liệu và schema MySQL, rồi triển khai xác thực và phân quyền.
