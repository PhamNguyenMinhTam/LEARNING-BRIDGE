import { subject, lessons, mockPublicGuides } from '../../mock/demo-data.js';
import { renderGuide } from '../../shared/guide.js';
import { el, link, list } from '../../shared/ui.js';

const params = new URLSearchParams(location.search);
const page = document.body.dataset.page;
const target = document.querySelector('#content');
const title = document.querySelector('h1');
const subjectsUrl = '/learner/subjects.html';
const lessonsUrl = `/learner/lessons.html?subject=${subject.id}`;
const bridgesUrl = id => `/learner/bridges.html?lesson=${id}`;

function message(text, href, label) {
  target.append(el('p', {}, text), link(href, label));
}

if (page === 'learner/subjects') {
  target.append(list([link(lessonsUrl, subject.title)]));
} else if (page === 'learner/lessons') {
  if (params.get('subject') !== subject.id) {
    message('Hãy chọn một môn để xem các bài học.', subjectsUrl, 'Xem môn học');
  } else {
    title.textContent = subject.title;
    target.append(link(subjectsUrl, 'Tất cả môn học'),
      list(lessons.filter(lesson => lesson.subjectId === subject.id)
        .map(lesson => link(bridgesUrl(lesson.id), lesson.title))));
  }
} else if (page === 'learner/bridges') {
  const lesson = lessons.find(item => item.id === params.get('lesson'));
  if (!lesson) {
    message('Hãy chọn một bài học để xem cầu nối.', lessonsUrl, 'Xem bài học');
  } else {
    title.textContent = lesson.title;
    const guides = mockPublicGuides.filter(guide => guide.lessonId === lesson.id);
    target.append(link(lessonsUrl, 'Tất cả bài học'), guides.length
      ? list(guides.map(guide => link(`/learner/bridge-detail.html?bridge=${guide.id}`, guide.title)))
      : el('p', {}, 'Bài học này chưa có cầu nối công khai.'));
  }
} else {
  const guide = mockPublicGuides.find(item => item.id === params.get('bridge'));
  if (!guide) {
    message('Hãy chọn một cầu nối công khai để xem chi tiết.', lessonsUrl, 'Xem bài học');
  } else {
    title.textContent = guide.title;
    target.append(link(bridgesUrl(guide.lessonId), 'Cầu nối của bài học'));
    renderGuide(guide, target, true);
  }
}
