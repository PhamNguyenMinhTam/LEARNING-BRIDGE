# Mô hình dữ liệu dự kiến

| Thực thể | Dữ liệu chính và liên hệ |
| --- | --- |
| users | Mã người dùng, tên hiển thị, vai trò giảng viên hoặc quản trị, trạng thái tài khoản |
| subjects | Mã và tên môn học, có nhiều bài |
| lessons | Mã, tên, thứ tự, thuộc một môn và có thể có nhiều cầu nối |
| bridges | Mã, bài học, tác giả, trạng thái, đối tượng, phạm vi, ngày cập nhật, tên và phiên bản tài liệu chính, chương/mục và link chính thức |
| learning_requirements | Yêu cầu học tập và thứ tự trong một cầu nối |
| resources | Nguồn thuộc cầu nối, tiêu đề, PDF hoặc URL, quyền chia sẻ, khóa lưu trữ riêng cho PDF |
| coverage_mappings | Nguồn, yêu cầu, mức đáp ứng, chỉ dẫn đọc, khoảng thiếu và gợi ý bổ sung |
| study_steps | Thứ tự, chỉ dẫn và nguồn/yêu cầu tham chiếu |
| self_check_questions | Câu hỏi, thứ tự, lựa chọn, đáp án và giải thích. Chỉ dùng cho tự học |
| reviews | Cầu nối, người duyệt, quyết định, lí do, trạng thái trước/sau và thời điểm |
| feedback | Cầu nối, loại phản hồi, nội dung, thời điểm và trạng thái xử lí |
| pilot_events | Loại thao tác, mã cầu nối, mốc thời gian cần thiết, mã tham gia tự nguyện khi cần nối phiên |

Một `resource` mô tả nguồn. Một `coverage_mapping` mô tả quan hệ giữa một nguồn và một yêu cầu, và cả hai phải thuộc cùng cầu nối. Quan hệ nhiều-nhiều cho phép một nguồn phục vụ nhiều yêu cầu và nhiều nguồn cùng bổ sung một yêu cầu. Chốt quy tắc duy nhất cho từng cặp khi thiết kế schema MySQL.

PDF thật cần lưu ngoài `public/` và được phát qua endpoint kiểm tra vai trò, quyền sở hữu và trạng thái xuất bản. Tài liệu chính có metadata và link chính thức. Pilot mặc định không thu tên, email, IP hoặc dấu vân tay thiết bị cho analytics.
