import { SOON, STORES } from './app-links.js';

export function storeButtons() {
  return Object.values(STORES).map(({ name, phone, url }) => {
    const b = document.createElement(url ? 'a' : 'span');
    b.className = 'store';
    if (url) Object.assign(b, { href: url, target: '_blank', rel: 'noopener' });
    b.append(Object.assign(document.createElement('small'), { textContent: url ? `Get it for ${phone}` : SOON }), Object.assign(document.createElement('b'), { textContent: name }));
    return b;
  });
}
