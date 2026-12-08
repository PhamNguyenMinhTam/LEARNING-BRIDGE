import { accounts, publishedGuide } from './demo-data.js';

const authorId = accounts[0].id;
export const guides = [
  publishedGuide,
  { id: 'variables-draft', lessonId: 'variables', authorId, status: 'draft',
    title: 'Biến và kiểu dữ liệu', scope: 'Chọn kiểu dữ liệu cho bài tập nhập xuất cơ bản.' },
  { id: 'functions-review', lessonId: 'functions', authorId, status: 'pending_review',
    title: 'Hàm và truyền tham số', scope: 'Viết hàm đơn giản và giải thích truyền theo giá trị.',
    audience: 'Người mới học C++ đã biết biến và kiểu int.',
    updated: '2026-12-02',
    primary: {
      title: 'Tài liệu chính của học phần (dữ liệu minh họa)',
      edition: 'Phiên bản chờ xác minh',
      section: 'Mục hàm và tham số trong đề cương minh họa',
      url: null
    },
    requirements: [
      { id: 'value', text: 'Giải thích vì sao thay đổi tham số truyền theo giá trị không đổi biến ở nơi gọi.' }
    ],
    resources: [
      { id: 'function-handout', title: 'Phiếu đọc về truyền tham số', type: 'PDF minh họa', url: null }
    ],
    mappings: [
      ['function-handout', 'value', 'covered', 'Trang 1, mục 2. Theo dõi giá trị trước và sau khi gọi hàm.', '—']
    ],
    steps: ['Đọc mục 2 và dự đoán giá trị của biến sau khi gọi hàm.'],
    questions: [
      { prompt: 'Với void reset(int x) { x = 0; }, n bằng bao nhiêu sau int n = 5; reset(n);?',
        choices: ['0', '5'], answer: 1, explanation: 'Tham số x nhận bản sao của n. Phép gán chỉ đổi x.' }
    ] }
];
export const feedback = [
  { id: 'fb-01', bridgeId: publishedGuide.id, type: 'Chỉ dẫn đọc', message: 'Muốn có thêm ví dụ về vòng đời của biến.' },
  { id: 'fb-02', bridgeId: publishedGuide.id, type: 'Báo link lỗi', message: 'Nguồn thực hành chưa có đường dẫn để mở.' }
];
export const pilot = [
  ['Tìm đúng nguồn theo yêu cầu', '8 / 12 người học'],
  ['Giải thích đúng một phần còn thiếu', '7 / 12 người học'],
  ['Thời gian biên soạn trung vị', '55 phút / cầu nối'],
  ['Khó khăn hay gặp', 'Phân biệt phần đã đáp ứng với phần cần bổ sung']
];
