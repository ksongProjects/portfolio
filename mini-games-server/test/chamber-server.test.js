import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProfiles, fingerprint } from '../arcade-profiles.js';
import { createAccounts } from '../accounts.js';
import { joinConsent, readConsent, readResult } from '../chamber.js';
import { CHAMBER, CHAMBER_TERMS, measure, newBuild } from '../rules/arcade-chamber.js';
import { startServer } from '../server.js';
import { createStats } from '../stats.js';

const KEY = 'c'.repeat(32);
const ID = fingerprint(KEY);
const PASSWORD = 'a password for this test only';
const DATABASE = process.env.TEST_DATABASE_URL;
const NOW = Date.UTC(2027, 0, 2);
const RESULT = { by: 'robot', dummy: 'still', distance: 'near', style: 'stand', rules: CHAMBER, version: '1.11.0', build: { gun: 'mortar', ammo: ['ice'], traits: ['arm'], finds: { power: 1 } }, hearts: 4, soak: 3.4, rate: 0.43, dps: 0.87, burst: 1, hit: 1, tank: 2, slow: 0.5, from: { direct: 0.5, splash: 0.5 } };

let asked = 0;
async function serve(more = {}) {
  const accounts = createAccounts();
  const profiles = createProfiles(undefined, accounts);
  const server = await startServer({ port: 0, accounts, profiles, clock: () => NOW, stats: createStats(undefined, () => NOW), ...more });
  const post = async (path, body) => { const res = await fetch(`http://127.0.0.1:${server.port}${path}`, { method: 'POST', headers: { 'x-real-ip': `10.0.0.${asked += 1}` }, body: JSON.stringify({ key: KEY, ...body }) }); return { status: res.status, ...await res.json() }; };
  const chamber = (body) => post('/arcade/chamber', body);
  const usage = (share = true) => post('/arcade/events', { share, terms: '2026-12-29', events: [] });
  const seen = () => server.stats.waiting.filter((e) => e.kind === 'chamber' && e.player === ID);
  return { ...server, post, chamber, usage, seen };
}

test('the Hydrochamber takes two agreements, and one never counts as the other', async () => {
  const { chamber, usage, seen, profiles, close } = await serve();
  try {
    const consent = async () => (await profiles.load(ID)).consent;
    // nothing, and then only the second one
    assert.deepEqual(await chamber({ share: true, results: [RESULT] }), { status: 200, no: 'usage', terms: CHAMBER_TERMS, since: null, kept: 0 });
    assert.equal((await chamber({ share: true, agree: CHAMBER_TERMS, results: [RESULT] })).no, 'usage');
    assert.deepEqual(await consent(), {});
    // only the first one
    await usage();
    assert.deepEqual(await consent(), { usage: { v: '2026-12-29', at: NOW } });
    assert.deepEqual([(await chamber({ share: true, results: [RESULT] })).no, seen().length], ['chamber', 0]);
    // not to another wording, and not without the first one in the same breath
    assert.equal((await chamber({ share: true, agree: '2020-01-01' })).no, 'chamber');
    assert.equal((await chamber({ share: true, agree: true })).no, 'chamber');
    assert.equal((await chamber({ agree: CHAMBER_TERMS })).no, 'usage');
    assert.equal((await chamber({ share: false, agree: CHAMBER_TERMS })).no, 'usage');
    // both
    assert.deepEqual(await chamber({ share: true, agree: CHAMBER_TERMS }), { status: 200, no: '', terms: CHAMBER_TERMS, since: NOW, kept: 0 });
    assert.deepEqual((await consent()).chamber, { v: CHAMBER_TERMS, at: NOW });
    assert.equal((await chamber({ share: true, results: [RESULT, { ...RESULT, by: 'hand' }, null, { ...RESULT, rules: 0 }] })).kept, 2);
    assert.deepEqual(seen().map((e) => e.what), ['robot/still/near', 'hand/still/near']);
    assert.equal((await chamber({ share: false, results: [RESULT] })).kept, 0); // the app has to say it every time
    assert.equal(seen().length, 2);
  } finally { await close(); }
});

test('taking back either of them shuts it and deletes the results', async () => {
  const { chamber, usage, seen, post, stats, close } = await serve();
  try {
    const open = async () => { await usage(); await post('/arcade/events', { share: true, terms: '2026-12-29', events: [{ kind: 'tap', what: 'shop' }] }); await chamber({ share: true, agree: CHAMBER_TERMS, results: [RESULT] }); };
    await open();
    assert.equal(seen().length, 1);
    assert.equal((await chamber({ share: true, withdraw: true })).no, 'chamber');
    assert.equal(seen().length, 0);
    assert.equal(stats.waiting.filter((e) => e.player === ID).length, 1); // the other play data stays
    assert.deepEqual([(await chamber({ share: true, results: [RESULT] })).no, seen().length], ['chamber', 0]);
    await open();
    await usage(false);
    assert.equal(stats.waiting.filter((e) => e.player === ID).length, 0);
    assert.equal((await chamber({ share: true, results: [RESULT] })).no, 'usage');
    await usage(); // sharing again does not open it again
    assert.equal((await chamber({ share: true, results: [RESULT] })).no, 'chamber');
  } finally { await close(); }
});

test('its results come in through no other door', async () => {
  const { chamber, usage, post, stats, close } = await serve();
  try {
    await usage();
    await chamber({ share: true, agree: CHAMBER_TERMS });
    assert.equal((await post('/arcade/events', { share: true, events: [{ kind: 'chamber', what: 'robot/still/near', data: RESULT }] })).kept, 0);
    assert.equal(stats.waiting.length, 0);
  } finally { await close(); }
});

test('of a result only what is listed is kept', () => {
  const { what, data } = readResult({ ...RESULT, name: 'Ann', build: { ...RESULT.build, ammo: ['ice', 'mail@example.com'], note: 'hello' }, dps: 1e9, soak: 'x', from: { direct: 0.333333, other: 1 } });
  assert.equal(what, 'robot/still/near');
  assert.deepEqual(data, { gun: 'mortar', ammo: ['ice'], traits: ['arm'], finds: { power: 1 }, style: 'stand', rules: CHAMBER, version: '1.11.0', hearts: 4, soak: null, rate: 0.43, dps: 1000, burst: 1, hit: 1, tank: 2, slow: 0.5, secs: null, from: { direct: 0.33 } });
  for (const wrong of [{ by: 'me' }, { dummy: 'constructor' }, { distance: '' }, { style: 'fly' }]) assert.equal(readResult({ ...RESULT, ...wrong }), null);
  assert.ok(readResult({ ...RESULT, ...measure({ build: newBuild(), dummy: 'crowd', distance: 'near' }), by: 'robot' }).data.dps > 0);
});

test('what is kept of an agreement, and what a sign-in makes of two', () => {
  const [old, late] = [{ v: 'a', at: 1 }, { v: 'b', at: 2 }];
  assert.deepEqual(readConsent({ usage: old, chamber: late, other: old }), { usage: old, chamber: late });
  assert.deepEqual(readConsent({ chamber: late }), {});
  assert.deepEqual(readConsent({ usage: { v: '<b>', at: 1 }, chamber: late }), {});
  assert.deepEqual(readConsent(null), {});
  assert.deepEqual(joinConsent({ usage: old }, { usage: late, chamber: late }), { usage: late, chamber: late });
  assert.deepEqual(joinConsent({}, {}), {});
});

test('whoever deletes their account loses both agreements and all results', async () => {
  const { chamber, usage, seen, post, profiles, close } = await serve();
  try {
    await usage();
    await chamber({ share: true, agree: CHAMBER_TERMS, results: [RESULT] });
    await post('/arcade/account', { remove: true });
    assert.equal(seen().length, 0);
    assert.deepEqual((await profiles.load(ID)).consent, {});
  } finally { await close(); }
});

test('agreements and results in the database, and what the page makes of them', { skip: !DATABASE }, async () => {
  const profiles = createProfiles(DATABASE);
  const stats = createStats(DATABASE);
  const { chamber, usage, port, close } = await serve({ profiles, stats, statsPassword: PASSWORD, clock: Date.now });
  const page = async () => { const res = await fetch(`http://127.0.0.1:${port}/stats?days=1`, { headers: { authorization: `Basic ${Buffer.from(`me:${PASSWORD}`).toString('base64')}` } }); return res.text(); };
  try {
    await usage();
    await chamber({ share: true, agree: CHAMBER_TERMS, results: [RESULT, { ...RESULT, by: 'hand', hit: 0.4 }] });
    while (profiles.store.waits(ID)) await profiles.store.retry();
    const other = createProfiles(DATABASE);
    const { consent } = await other.load(ID);
    assert.equal(consent.chamber.v, CHAMBER_TERMS);
    await other.store.close();
    const text = await page();
    for (const part of ['Hydrochamber: weapons', 'Player, standing, near', 'Sky Mortar: Ice Water, Heavy Water, 1 traits', '0.87', '3.40 s', '40%']) assert.ok(text.includes(part), part);
    await chamber({ share: true, withdraw: true });
    const [{ n }] = await stats.store.sql`select count(*)::int as n from arcade_events where player = ${ID} and kind = 'chamber'`;
    assert.equal(n, 0);
  } finally {
    await stats.forget(ID);
    await profiles.remove(ID);
    await close();
    await stats.close();
    await profiles.store.close();
  }
});
