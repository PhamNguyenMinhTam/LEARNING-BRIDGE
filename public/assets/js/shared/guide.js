import { accounts, coverageLabels } from '../mock/demo-data.js';
import { el, link, list, section, table } from './ui.js';

function selfCheck(questions) {
  return section('Tự kiểm tra', el('p', {}, 'Chỉ dùng trong demo. Kết quả không được lưu.'),
    ...questions.map((question, index) => {
      const result = el('p', { class: 'quiz-result', role: 'status' });
      const choices = question.choices.map((choice, choiceIndex) => {
        const input = el('input', { type: 'radio', name: `question-${index}` });
        input.addEventListener('change', () => {
          const verdict = choiceIndex === question.answer ? 'Đúng.' : 'Chưa đúng.';
          result.textContent = `${verdict} Đáp án: ${question.choices[question.answer]}. ${question.explanation}`;
        });
        return el('label', {}, input, ` ${choice}`);
      });
      return el('fieldset', {}, el('legend', {}, `${index + 1}. ${question.prompt}`),
        ...choices, result);
    }));
}

export function renderGuide(guide, target, showFeedback = false) {
  const author = accounts.find(account => account.id === guide.authorId);
  const requirements = new Map(guide.requirements.map(item => [item.id, item.text]));
  const resources = new Map(guide.resources.map(item => [item.id, item.title]));
  target.append(
    el('p', {}, `Người biên soạn: ${author.name} · Cập nhật: `,
      el('time', { datetime: guide.updated }, guide.updated.split('-').reverse().join('/'))),
    el('p', {}, `Đối tượng: ${guide.audience} Phạm vi: ${guide.scope}`),
    section('Tài liệu chính', el('p', {}, guide.primary.title),
      list([guide.primary.edition, guide.primary.section]),
      el('p', {}, guide.primary.url ? link(guide.primary.url, 'Mở nguồn chính thức') : 'Chưa có link chính thức đã xác minh.')),
    section('Yêu cầu học tập', list([...requirements.values()], true)),
    section('Nguồn thay thế', el('p', {}, 'Các chỉ dẫn trang/mục mô phỏng cách ghi trên nguồn thật. Demo chưa có file hoặc link đã xác minh.'),
      ...guide.resources.map(resource => el('p', { class: 'actions' },
        `${resource.title} · ${resource.type}`,
        resource.url ? link(resource.url, 'Mở nguồn') : el('button', { type: 'button', disabled: '' }, 'Mở nguồn')))),
    section('Bảng đối chiếu', table('Mức đáp ứng theo từng nguồn và yêu cầu',
      ['Nguồn', 'Yêu cầu', 'Mức đáp ứng', 'Trang/mục cần đọc', 'Phần thiếu và cách bổ sung'],
      guide.mappings.map(([resource, requirement, coverage, reading, gap]) =>
        [resources.get(resource), requirements.get(requirement), coverageLabels[coverage], reading, gap]),
      'coverage-table')),
    section('Thứ tự học đề xuất', list(guide.steps, true)),
    selfCheck(guide.questions)
  );

  if (showFeedback) {
    target.append(section('Phản hồi và báo link lỗi',
      el('p', {}, 'Gửi phản hồi và báo link lỗi chưa triển khai.'),
      el('div', { class: 'actions' },
        el('button', { type: 'button', disabled: '' }, 'Gửi phản hồi'),
        el('button', { type: 'button', disabled: '' }, 'Báo link lỗi'))));
  }
}
