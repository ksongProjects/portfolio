/** Where the phone game can be had. Put the address of its page here once a store has it, and the button becomes a link. */
const STORES = [
  { name: 'App Store', phone: 'iPhone', url: '' },
  { name: 'Google Play', phone: 'Android', url: '' },
];
const SOON = 'Coming in 2027';

/** The phone app says so in the name of its browser. Everyone else gets the demo. */
export const inApp = /\bPuddleKings\//.test(navigator.userAgent);

export function storeButtons() {
  return STORES.map(({ name, phone, url }) => {
    const b = document.createElement(url ? 'a' : 'span');
    b.className = 'store';
    if (url) Object.assign(b, { href: url, target: '_blank', rel: 'noopener' });
    b.append(Object.assign(document.createElement('small'), { textContent: url ? `Get it for ${phone}` : SOON }), Object.assign(document.createElement('b'), { textContent: name }));
    return b;
  });
}
