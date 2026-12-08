export function el(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== null) element.setAttribute(name, value);
  }
  element.append(...children);
  return element;
}

export function link(href, label) {
  return el('a', { href }, label);
}

export function list(items, ordered = false) {
  return el(ordered ? 'ol' : 'ul', {}, ...items.map(item => el('li', {}, item)));
}

export function section(title, ...content) {
  return el('section', { class: 'panel' }, el('h2', {}, title), ...content);
}

export function table(caption, headings, rows, className = '') {
  return el('div', { class: 'table-scroll', role: 'region', 'aria-label': caption, tabindex: '0' },
    el('table', { class: className }, el('caption', {}, caption),
      el('thead', {}, el('tr', {}, ...headings.map(heading => el('th', { scope: 'col' }, heading)))),
      el('tbody', {}, ...rows.map(row => el('tr', {}, ...row.map(cell => el('td', {}, cell)))))));
}
