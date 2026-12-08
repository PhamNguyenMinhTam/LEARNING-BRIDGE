import { el } from './ui.js';

const page = document.body.dataset.page;
const area = page.split('/')[0];
const menu = {
  instructor: [
    ['/instructor/dashboard.html', 'Tổng quan'],
    ['/instructor/bridges.html', 'Cầu nối của tôi'],
    ['/instructor/bridge-editor.html', 'Biên soạn'],
    ['/instructor/bridge-preview.html', 'Xem trước mẫu']
  ],
  admin: [
    ['/admin/dashboard.html', 'Tổng quan'],
    ['/admin/instructors.html', 'Giảng viên'],
    ['/admin/reviews.html', 'Chờ duyệt'],
    ['/admin/feedback.html', 'Phản hồi'],
    ['/admin/pilot.html', 'Thử nghiệm']
  ]
};

function navigation(label, links) {
  return el('nav', { 'aria-label': label }, ...links.map(([href, title]) =>
    el('a', { href, 'aria-current': location.pathname === href ? 'page' : null }, title)));
}

document.querySelector('.site-header').append(el('div', { class: 'container' },
  el('a', { class: 'brand', href: '/' }, 'Learning Bridge'),
  navigation('Điều hướng chính', [
    ['/learner/subjects.html', 'Người học'],
    ['/instructor/dashboard.html', 'Demo giảng viên'],
    ['/admin/dashboard.html', 'Demo quản trị'],
    ['/auth/login.html', 'Đăng nhập']
  ])));
if (menu[area]) {
  document.querySelector('#demo-note').before(el('div', { class: 'role-nav' },
    navigation('Điều hướng theo vai trò', menu[area])));
}
document.querySelector('.site-footer').append(el('div', { class: 'container' },
  'Learning Bridge · Bản khung Phase 1'));
