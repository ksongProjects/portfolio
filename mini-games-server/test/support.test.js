import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startServer } from '../server.js';
import { createSupport } from '../support.js';

const TO = 'us@example.com';
const LETTER = { kind: 'idea', text: 'More ducks, please.' };
const make = (more = {}) => {
  const mails = [];
  let now = 0;
  const support = createSupport({ key: 'k', to: TO }, { send: async (mail) => { mails.push(mail); }, clock: () => now, ...more });
  return { mails, support, later: (ms) => { now += ms; } };
};

test('a message becomes a mail to us', async () => {
  const { mails, support } = make();
  assert.deepEqual(await support.write({ ...LETTER, text: ' One\r\n\u0007two ', mail: ' mia@example.org ', version: '1.2.0', phone: 'android\n36' }, 'a'), { no: '' });
  const [mail] = mails;
  assert.deepEqual([mail.to, mail.reply_to, mail.subject], [[TO], 'mia@example.org', 'Puddle Kings: Idea']);
  assert.equal(mail.text, 'One\ntwo\n\n--\nAnswer to: mia@example.org\nApp: 1.2.0\nPhone: android 36\n');
  await support.write(LETTER, 'a');
  assert.ok(!('reply_to' in mails[1]));
  assert.equal(mails[0].html, undefined);
});

test('nonsense and wrong addresses are not sent', async () => {
  const { mails, support } = make();
  for (const wish of [{}, { ...LETTER, text: ' \n ' }, { ...LETTER, text: 5 }, { ...LETTER, kind: 'toString' }, { text: 'hi' }]) assert.equal(await support.write(wish, 'a'), null);
  for (const mail of ['mia', 'mia@home', 'a@b.cc, c@d.ee', 'Mia <a@b.cc>', `${'a'.repeat(250)}@b.cc`]) assert.deepEqual(await support.write({ ...LETTER, mail }, 'a'), { no: 'mail' });
  assert.equal(mails.length, 0);
});

test('nobody can flood us', async () => {
  const { mails, support, later } = make();
  for (let n = 0; n < 3; n += 1) assert.equal((await support.write(LETTER, 'a')).no, '');
  assert.equal((await support.write(LETTER, 'a')).no, 'often');
  assert.equal((await support.write(LETTER, 'b')).no, '');
  later(11 * 60_000);
  assert.equal((await support.write(LETTER, 'a')).no, '');
  for (let n = mails.length; n < 80; n += 1) await support.write(LETTER, `ip${n}`);
  await assert.rejects(support.write(LETTER, 'new'), /too many/);
  later(25 * 60 * 60_000);
  assert.equal((await support.write(LETTER, 'new')).no, '');
});

test('a mail that did not go out does not count, and without settings none does', async () => {
  const { support } = make({ send: async () => { throw new Error('down'); } });
  for (let n = 0; n < 5; n += 1) await assert.rejects(support.write(LETTER, 'a'), /down/);
  await assert.rejects(createSupport().write(LETTER, 'a'), /not set/);
});

test('the app writes through the server, and never learns the address', async (t) => {
  const mails = [];
  let down = false;
  const support = createSupport({ key: 'k', to: TO }, { send: async (mail) => { if (down) throw new Error(`no way to ${TO}`); mails.push(mail); } });
  const server = await startServer({ port: 0, support });
  t.after(() => server.close());
  const ask = async (body, headers) => {
    const res = await fetch(`http://127.0.0.1:${server.port}/arcade/support`, { method: 'POST', headers: { origin: 'puddlekings://app', ...headers }, body: JSON.stringify(body) });
    const text = await res.text();
    assert.ok(!text.includes(TO));
    return [res.status, JSON.parse(text)];
  };
  const long = '물\n"'.repeat(333);
  assert.deepEqual(await ask({ ...LETTER, text: long }), [200, { no: '' }]);
  assert.ok(mails[0].text.startsWith(long.trim()));
  assert.equal((await ask(LETTER, { origin: 'https://example.com' }))[0], 403);
  assert.equal((await ask({ ...LETTER, text: 'x'.repeat(8000) }))[0], 413);
  assert.equal((await ask({ text: '' }))[0], 400);
  down = true;
  assert.deepEqual(await ask(LETTER), [503, {}]);
});
