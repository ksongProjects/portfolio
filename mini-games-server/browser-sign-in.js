import { randomBytes } from 'node:crypto';
import { fingerprint } from './arcade-profiles.js';

/** Where each provider asks people to sign in, and what we ask for: only who it is, no name and no mail address. */
const PAGES = {
  google: { url: 'https://accounts.google.com/o/oauth2/v2/auth', ask: { response_type: 'id_token', scope: 'openid', prompt: 'select_account' } },
  apple: { url: 'https://appleid.apple.com/auth/authorize', ask: { response_type: 'code id_token' } },
};
const SIGN_IN_MS = 10 * 60_000; // so long somebody may take on the page of the provider
const TICKET_MS = 2 * 60_000;
const MOST = 5000; // that wait at the same time; the oldest one goes first
const BACK = 'puddlekings://signed-in'; // the app, and never another address

/**
 * Signing in with the browser of the phone. The app asks for the address of a provider's page, the provider sends its answer to us,
 * and we send the browser back to the app with a ticket. A ticket is good once, for a moment, and only with the key that began,
 * so nobody can use the ticket of somebody else or make them sign in for a stranger. `clients` are our ids there: { google, apple }.
 */
export function createBrowserSignIn({ signIn, publicUrl = '', clients = {}, clock = Date.now } = {}) {
  const begun = new Map(); // state: { provider, nonce, owner, until }
  const tickets = new Map(); // ticket: { provider, sub, owner, until }
  const has = (provider) => Object.hasOwn(PAGES, String(provider)) && !!clients[provider] && publicUrl.startsWith('https://');
  const secret = () => randomBytes(24).toString('base64url');
  const keep = (map, id, it) => {
    for (const [old, { until }] of map) if (until < clock() || map.size >= MOST) map.delete(old); else break; // the oldest ones are first
    map.set(id, it);
  };
  const take = (map, id) => {
    const it = map.get(id);
    map.delete(id);
    return it && it.until >= clock() ? it : null;
  };
  const answerTo = (provider) => `${publicUrl.replace(/\/+$/, '')}/arcade/sign-in/${provider}`;

  return {
    ways: Object.keys(PAGES).filter(has),
    /** The page to open for the player with this key, or null if this provider is off. */
    begin(key, provider) {
      if (!has(provider)) return null;
      const [state, nonce] = [secret(), secret()];
      keep(begun, state, { provider, nonce, owner: fingerprint(key), until: clock() + SIGN_IN_MS });
      return `${PAGES[provider].url}?${new URLSearchParams({ ...PAGES[provider].ask, client_id: clients[provider], redirect_uri: answerTo(provider), response_mode: 'form_post', state, nonce })}`;
    },
    /** What the provider answered. Returns the address that leads back into the app. */
    async finish(provider, { state, id_token: token }) {
      const it = take(begun, state);
      if (!it || it.provider !== provider || !token) return `${BACK}?no=1`;
      const sub = await signIn.check(provider, token, { client: clients[provider], nonce: it.nonce });
      if (!sub) return `${BACK}?no=1`;
      const ticket = secret();
      keep(tickets, ticket, { provider, sub, owner: it.owner, until: clock() + TICKET_MS });
      return `${BACK}?ticket=${ticket}`;
    },
    /** Who signed in with this ticket: { provider, sub }, or null. */
    redeem(key, ticket) {
      const it = take(tickets, ticket);
      return it?.owner === fingerprint(key) ? { provider: it.provider, sub: it.sub } : null;
    },
  };
}

/** The page between the provider and the app. It opens the app by itself; the button is for browsers that want a tap for that. */
export const pageBack = (address) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Puddle Kings</title>
<meta http-equiv="refresh" content="0;url=${address}">
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:20px;background:#0a1427;color:#eaf1ff;font:18px system-ui,sans-serif;text-align:center}a{padding:14px 28px;border-radius:14px;background:#33c3f2;color:#0a1427;font-weight:700;text-decoration:none}</style>
</head><body><p>${address.includes('ticket=') ? 'You are signed in.' : 'You are not signed in.'}</p><a href="${address}">Back to the game</a></body></html>`;
