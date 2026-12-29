import { createPublicKey, verify } from 'node:crypto';

/** Where each provider publishes its keys, and how it calls itself in a token. */
const PROVIDERS = {
  google: { keys: 'https://www.googleapis.com/oauth2/v3/certs', issuers: ['https://accounts.google.com', 'accounts.google.com'] },
  apple: { keys: 'https://appleid.apple.com/auth/keys', issuers: ['https://appleid.apple.com'] },
};
const KEYS_LAST_MS = 60 * 60_000;
const ASK_AGAIN_MS = 60_000; // an unknown key makes us look for new ones, but not more often than this
const SLACK_S = 60; // clocks differ a little

const fetchKeys = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`${url} answers ${res.status}`);
  return (await res.json()).keys;
};
const read = (part) => { try { const it = JSON.parse(Buffer.from(part, 'base64url')); return it && typeof it === 'object' ? it : null; } catch { return null; } };

/**
 * Checks the identity token that a phone got from Google or Apple. `ids` says for which apps a token may be made: { google: [...], apple: [...] }.
 * A provider without ids is off. Returns the provider's lasting id of the person, or null if the token is not good.
 * With `client` and `nonce` it must be made for that client and be the answer to that one question of ours.
 * It throws when the keys cannot be fetched. Mail address and name in the token are never looked at.
 */
export function createSignIn(ids = {}, { ask = fetchKeys, clock = Date.now } = {}) {
  const kept = new Map(); // provider: { at, keys }
  const has = (provider) => Object.hasOwn(PROVIDERS, String(provider)) && !!ids[provider]?.length;

  async function keyOf(provider, kid) {
    const find = () => kept.get(provider)?.keys.find((k) => k.kid === kid && k.kty === 'RSA');
    const age = clock() - (kept.get(provider)?.at ?? -Infinity);
    if (age > KEYS_LAST_MS || (!find() && age > ASK_AGAIN_MS)) kept.set(provider, { at: clock(), keys: await ask(PROVIDERS[provider].keys) });
    return find();
  }

  return {
    has,
    /** What the app needs to know to show the buttons. The id of an app is no secret. */
    ways: { google: ids.google?.[0] ?? null, apple: has('apple') },
    async check(provider, token, { client, nonce } = {}) {
      if (!(client ? Object.hasOwn(PROVIDERS, String(provider)) && nonce : has(provider)) || typeof token !== 'string') return null;
      const parts = token.split('.');
      const [head, body] = parts.map(read);
      if (parts.length !== 3 || head?.alg !== 'RS256' || typeof head.kid !== 'string' || !body) return null;
      const jwk = await keyOf(provider, head.kid);
      if (!jwk || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'))) return null;
      const now = clock() / 1000;
      const good = PROVIDERS[provider].issuers.includes(body.iss) && (client ? body.aud === client && body.nonce === nonce : ids[provider].includes(body.aud)) && body.exp > now - SLACK_S && !(body.iat > now + SLACK_S);
      return good && typeof body.sub === 'string' && body.sub ? body.sub : null;
    },
  };
}
