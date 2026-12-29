import { createHash } from 'node:crypto';

export const KINDS = { problem: 'Problem', idea: 'Idea', other: 'Something else' };
export const MOST_LETTERS = 1000;
const MOST_PER_IP = 3;
const IP_WAITS_MS = 10 * 60_000;
const MOST_PER_DAY = 80; // the free plan of the mail service sends 100
const DAY_MS = 24 * 60 * 60_000;
const ADDRESS = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;

/** Resend, because the host only lets mail out over https. It gets the same key for the same mail, and then sends it only once. */
async function post(mail, key) {
  const body = JSON.stringify(mail);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', body, signal: AbortSignal.timeout(8000),
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'idempotency-key': createHash('sha256').update(body).digest('hex') },
  });
  if (!res.ok) throw new Error(`the mail service answers ${res.status}`);
}

/** Text without control characters, other than new lines. */
const plain = (text, most) => (typeof text === 'string' ? text.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, (c) => (c === '\t' ? ' ' : '')).trim().slice(0, most) : '');
const line = (text, most) => plain(text, most * 2).replace(/\n/g, ' ').slice(0, most);

/**
 * Sends what players write to us as a mail. The address `to` is only known here: the app never gets to see it, also not in an error.
 * Nothing is kept but when somebody wrote, for a day at most and in memory.
 */
export function createSupport({ key, to, from = 'Puddle Kings <onboarding@resend.dev>' } = {}, { send = post, clock = Date.now } = {}) {
  let sent = []; // { ip, at }

  return {
    /** Answers { no: '' } when the mail is on its way, `no: 'mail'` for a wrong address, `no: 'often'` for too many, and null if it makes no sense. */
    async write(wish, ip) {
      const text = plain(wish.text, MOST_LETTERS);
      if (!text || !Object.hasOwn(KINDS, String(wish.kind))) return null;
      const mail = line(wish.mail, 255);
      if (mail && (mail.length > 254 || !ADDRESS.test(mail))) return { no: 'mail' };
      if (!key || !to) throw new Error('RESEND_API_KEY and SUPPORT_EMAIL are not set');
      const now = clock();
      sent = sent.filter((s) => now - s.at < DAY_MS);
      if (sent.filter((s) => s.ip === ip && now - s.at < IP_WAITS_MS).length >= MOST_PER_IP) return { no: 'often' };
      if (sent.length >= MOST_PER_DAY) throw new Error('too many mails today');
      const mine = { ip, at: now };
      sent.push(mine);
      try {
        await send({
          from, to: [to], subject: `Puddle Kings: ${KINDS[wish.kind]}`, ...(mail && { reply_to: mail }),
          text: `${text}\n\n--\nAnswer to: ${mail || 'no address given'}\nApp: ${line(wish.version, 20) || '?'}\nPhone: ${line(wish.phone, 40) || '?'}\n`,
        }, key);
      } catch (error) {
        sent = sent.filter((s) => s !== mine); // so they can try again
        throw error;
      }
      return { no: '' };
    },
  };
}
