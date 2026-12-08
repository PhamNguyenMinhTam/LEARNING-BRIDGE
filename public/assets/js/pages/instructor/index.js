import { lessons, publishedGuide, statusLabels } from '../../mock/demo-data.js';
import { guides } from '../../mock/internal-data.js';
import { renderGuide } from '../../shared/guide.js';
import { el, link, list, table } from '../../shared/ui.js';

const target = document.querySelector('#content');
const page = document.body.dataset.page;

if (page === 'instructor/dashboard') {
  target.append(list(Object.entries(statusLabels).map(([status, label]) =>
    `${label}: ${guides.filter(guide => guide.status === status).length}`)),
    link('/instructor/bridges.html', 'Xem danh sách cầu nối'));
} else if (page === 'instructor/bridges') {
  target.append(table('Cầu nối trong demo', ['Cầu nối', 'Trạng thái'],
    guides.map(guide => [guide.title, statusLabels[guide.status]])),
    el('p', {}, link('/instructor/bridge-editor.html', 'Mở form biên soạn')));
} else if (page === 'instructor/bridge-editor') {
  document.querySelector('#editor-lessons').append(...lessons.map(lesson =>
    el('option', { value: lesson.id }, lesson.title)));
  document.querySelector('form').addEventListener('submit', event => event.preventDefault());
} else {
  renderGuide(publishedGuide, target);
}
