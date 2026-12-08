import { accounts, statusLabels } from '../../mock/demo-data.js';
import { guides, feedback, pilot } from '../../mock/internal-data.js';
import { renderGuide } from '../../shared/guide.js';
import { el, link, list, section, table } from '../../shared/ui.js';

const target = document.querySelector('#content');
const page = document.body.dataset.page;
const pending = guides.filter(guide => guide.status === 'pending_review');
const instructors = accounts.filter(account => account.role === 'instructor');
const guideTitle = id => guides.find(guide => guide.id === id).title;

if (page === 'admin/dashboard') {
  target.append(list([
    link('/admin/reviews.html', `${pending.length} cầu nối chờ duyệt`),
    link('/admin/instructors.html', `${instructors.length} giảng viên`),
    link('/admin/feedback.html', `${feedback.length} phản hồi mẫu`),
    link('/admin/pilot.html', 'Xem số liệu thử nghiệm')
  ]));
} else if (page === 'admin/instructors') {
  target.append(table('Tài khoản giảng viên demo', ['Mã', 'Tên', 'Trạng thái'],
    instructors.map(account => [account.id, account.name, account.status])),
    el('p', {}, 'Cấp và quản lý tài khoản chưa triển khai.'));
} else if (page === 'admin/reviews') {
  target.append(table('Hàng chờ xét duyệt', ['Cầu nối', 'Trạng thái'],
    pending.map(guide => [link(`/admin/review-detail.html?bridge=${guide.id}`, guide.title),
      statusLabels[guide.status]])));
} else if (page === 'admin/review-detail') {
  const id = new URLSearchParams(location.search).get('bridge');
  const guide = pending.find(item => item.id === id);
  target.append(link('/admin/reviews.html', 'Về hàng chờ xét duyệt'));
  if (guide) {
    const preview = el('div');
    target.append(section('Bản xem trước',
      el('h3', {}, guide.title), el('p', {}, statusLabels[guide.status]), preview),
    section('Quyết định xét duyệt',
      el('label', {}, 'Lí do yêu cầu sửa', el('textarea', { name: 'reason' })),
      el('p', { class: 'actions' },
        el('button', { type: 'button', disabled: '' }, 'Duyệt và xuất bản'),
        el('button', { type: 'button', disabled: '' }, 'Yêu cầu sửa')),
      el('p', {}, 'Thao tác xét duyệt chưa triển khai.')));
    renderGuide(guide, preview);
  } else {
    target.append(el('p', {}, 'Hãy chọn một cầu nối đang chờ duyệt.'));
  }
} else if (page === 'admin/feedback') {
  target.append(table('Phản hồi minh họa', ['Cầu nối', 'Loại', 'Nội dung'],
    feedback.map(item => [guideTitle(item.bridgeId), item.type, item.message])));
} else {
  target.append(table('Chỉ số minh họa', ['Chỉ số', 'Giá trị mẫu'], pilot));
}
