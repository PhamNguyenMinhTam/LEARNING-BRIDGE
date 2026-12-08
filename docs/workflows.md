# Quy trình học liệu

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> pending_review: Giảng viên gửi
    changes_requested --> pending_review: Giảng viên gửi lại
    pending_review --> published: Quản trị duyệt
    pending_review --> changes_requested: Quản trị nêu lí do
    published --> hidden: Quản trị ẩn
    published --> draft: Giảng viên mở lại để sửa
```

Khi chuyển về bản nháp, cầu nối tạm ngừng hiển thị công khai và chỉ hiện lại sau khi được duyệt. Phase 1 dùng một bản hiện hành. Quản trị xử lí trạng thái `hidden`. Giảng viên không thể tự công khai lại cầu nối đã ẩn. Skeleton chỉ hiển thị trạng thái mẫu.

## Người học

```mermaid
flowchart LR
    A[Chọn môn và bài] --> B[Mở cầu nối công khai]
    B --> C[Đọc theo chỉ dẫn và học phần bổ sung]
    C --> D[Tự kiểm tra và gửi phản hồi nếu cần]
```

Người học tự làm câu hỏi để xem giải thích. Kết quả không được lưu làm điểm.

## Giảng viên

```mermaid
flowchart LR
    A[Đăng nhập bằng tài khoản được cấp] --> B[Soạn và đối chiếu nguồn]
    B --> C[Xem trước và gửi duyệt]
    C --> D[Chỉnh sửa theo yêu cầu nếu có]
    D --> C
```

Giảng viên kiểm tra chỉ dẫn đọc, quyền chia sẻ nguồn và phần còn thiếu trước mỗi lần gửi.

## Quản trị

```mermaid
flowchart LR
    A[Mở hàng chờ] --> B[Kiểm tra bản xem trước]
    B --> C[Duyệt và công khai]
    B --> D[Yêu cầu sửa kèm lí do]
    C --> E[Ẩn nếu phát hiện vấn đề]
```

Quản trị quản lí tài khoản, xem phản hồi và theo dõi pilot. Giảng viên chịu trách nhiệm về đánh giá chuyên môn.
