export const subject = { id: 'cpp-intro', title: 'Nhập môn lập trình C++' };
export const lessons = [
  { id: 'variables', subjectId: subject.id, title: 'Biến và kiểu dữ liệu' },
  { id: 'functions', subjectId: subject.id, title: 'Hàm và tham số' },
  { id: 'pointers', subjectId: subject.id, title: 'Con trỏ trong C++' }
];
export const accounts = [
  { id: 'instructor-demo', name: 'Giảng viên demo', role: 'instructor', status: 'Hoạt động' },
  { id: 'admin-demo', name: 'Quản trị viên demo', role: 'admin', status: 'Hoạt động' }
];
export const statusLabels = {
  draft: 'Bản nháp', pending_review: 'Chờ duyệt', changes_requested: 'Cần chỉnh sửa',
  published: 'Đã công khai', hidden: 'Đã ẩn'
};
export const coverageLabels = {
  covered: 'Đáp ứng', partial: 'Đáp ứng một phần', not_covered: 'Chưa đáp ứng'
};
export const publishedGuide = {
  id: 'pointers', lessonId: 'pointers', authorId: 'instructor-demo',
  status: 'published', title: 'Con trỏ trong C++',
  audience: 'Người mới học C++ đã biết biến, kiểu int và hàm.',
  scope: 'Con trỏ đến biến int trong C++11 trở lên.',
  updated: '2026-12-01',
  primary: {
    title: 'Tài liệu chính của học phần (dữ liệu minh họa)',
    edition: 'Phiên bản sẽ được xác minh trước pilot',
    section: 'Mục con trỏ cơ bản trong đề cương minh họa',
    url: null
  },
  requirements: [
    { id: 'address', text: 'Khai báo con trỏ kiểu int* và lấy địa chỉ của biến bằng &.' },
    { id: 'access', text: 'Đọc và sửa giá trị của biến thông qua phép giải tham chiếu *.' },
    { id: 'safety', text: 'Nhận biết con trỏ null và con trỏ trỏ tới biến đã hết vòng đời.' }
  ],
  resources: [
    { id: 'handout', title: 'Phiếu đọc do giảng viên biên soạn', type: 'PDF minh họa', url: null },
    { id: 'practice', title: 'Bài thực hành đọc và ghi qua con trỏ', type: 'Nguồn ngoài minh họa', url: null },
    { id: 'safety', title: 'Ghi chú an toàn về con trỏ', type: 'PDF minh họa', url: null }
  ],
  mappings: [
    ['handout', 'address', 'covered', 'Trang 1, ví dụ 1. Đọc int* p = &value.', '—'],
    ['handout', 'access', 'partial', 'Trang 2, ví dụ 2. Đọc giá trị bằng *p.', 'Bổ sung bài thực hành mục 2 để tập ghi qua *p.'],
    ['handout', 'safety', 'not_covered', '—', 'Đọc ghi chú an toàn mục 1 và 2.'],
    ['practice', 'address', 'partial', 'Mục 1. Nhận diện địa chỉ trong mã mẫu.', 'Đọc phiếu trang 1 để ôn khai báo.'],
    ['practice', 'access', 'covered', 'Mục 2, bài 1–2. Thử đọc *p rồi gán *p = 7.', '—'],
    ['practice', 'safety', 'not_covered', '—', 'Đọc ghi chú an toàn mục 1 và 2.'],
    ['safety', 'address', 'not_covered', '—', 'Đọc phiếu trang 1, ví dụ 1.'],
    ['safety', 'access', 'not_covered', '—', 'Làm bài thực hành mục 2.'],
    ['safety', 'safety', 'covered', 'Mục 1 về nullptr và mục 2 về vòng đời của biến.', '—']
  ],
  steps: [
    'Đọc phiếu trang 1–2 và phân biệt địa chỉ với giá trị được trỏ tới.',
    'Làm bài thực hành mục 2. Dự đoán giá trị của biến trước khi chạy.',
    'Đọc ghi chú an toàn mục 1–2, sau đó làm ba câu tự kiểm tra.'
  ],
  questions: [
    { prompt: 'Với int value = 5;, biểu thức nào lấy địa chỉ của value?',
      choices: ['value', '&value', '*value'], answer: 1, explanation: 'Toán tử & lấy địa chỉ của biến.' },
    { prompt: 'Sau int value = 5; int* p = &value; *p = 7;, value bằng bao nhiêu?',
      choices: ['5', '0', '7'], answer: 2, explanation: '*p chỉ chính biến value, nên phép gán đổi value thành 7.' },
    { prompt: 'Có thể đọc *p khi p bằng nullptr không?',
      choices: ['Không', 'Có, kết quả là 0', 'Có, nếu p có kiểu int*'], answer: 0,
      explanation: 'nullptr không trỏ tới đối tượng hợp lệ. Giải tham chiếu nó gây hành vi không xác định.' }
  ]
};
export const mockPublicGuides = [publishedGuide];
