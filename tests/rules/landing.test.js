// Landing page (Melissa, Dec 7 2026). Visitors without a working code see a landing page
// in place of the bare waitlist: an invite code box, a request-an-invite form with her
// qualifying questions, and a count of the first 25 invites left. Tests LP1 to LP12.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path'); const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const DAY = 864e5;
let C, M;
let base = process.env.BASE_URL, srv, browser;
test.before(async () => {
  C = await import('../../src/server/invites/core.mjs');
  M = await import('../../src/server/invites/memory-store.mjs');
  browser = await chromium.launch();
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3111'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3111';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(async () => { await browser.close(); if (srv) process.kill(-srv.pid); });

// ---- Rules over the in-memory store
test('LP1 a code issued before January 9, 2027 works through the end of January 9 (Mountain time)', async () => {
  const s = M.memoryStore();
  const issued = Date.parse('2026-12-18T17:00:00Z');
  const code = (await C.issueCodes(s, 1, issued)).codes[0];
  assert.equal(s._dump().invites.get(code).expires_at, '2027-01-10T07:00:00.000Z');
  assert.equal((await C.startRun(s, code, Date.parse('2027-01-10T06:59:00Z'))).ok, true, 'still good late on January 9 in Denver');
  assert.deepEqual(await C.startRun(s, code, Date.parse('2027-01-10T07:00:00Z')), { ok: false, reason: 'expired' });
});
test('LP2 a code issued early keeps the longer of 14 days and January 9; a code issued after January 9 gets 14 days', async () => {
  const s = M.memoryStore();
  const late = Date.parse('2027-01-03T12:00:00Z');
  const c1 = (await C.issueCodes(s, 1, late)).codes[0];
  assert.equal(Date.parse(s._dump().invites.get(c1).expires_at) - late, 14 * DAY, '14 days beats January 9 here');
  const after = Date.parse('2027-01-12T12:00:00Z');
  const c2 = (await C.issueCodes(s, 1, after)).codes[0];
  assert.equal(Date.parse(s._dump().invites.get(c2).expires_at) - after, 14 * DAY);
  assert.equal(C.expiresAt(new Date(Date.parse('2026-12-08T00:00:00Z')).toISOString()), '2027-01-10T07:00:00.000Z', 'expiresAt carries the same rule');
});
test('LP3 the request form is stored with every answer, trimmed and capped; email is still the only must', async () => {
  const s = M.memoryStore();
  const r = await C.joinWaitlist(s, { email: ' dana@acme.com ', first: ' Dana ', last: 'Ruiz', role: 'CFO or finance', leads: "Yes, it's mine", roi: 'Yes, to my board or CEO', why: 'x'.repeat(900), via: 'Pat at Acme' }, Date.parse('2026-12-08T00:00:00Z'));
  assert.equal(r.ok, true);
  const row = s._dump().waitlist[0];
  assert.equal(row.email, 'dana@acme.com'); assert.equal(row.first_name, 'Dana'); assert.equal(row.last_name, 'Ruiz');
  assert.equal(row.role, 'CFO or finance'); assert.equal(row.leads_ai, "Yes, it's mine"); assert.equal(row.roi_owner, 'Yes, to my board or CEO');
  assert.equal(row.why.length, 500); assert.equal(row.via, 'Pat at Acme');
  assert.deepEqual(await C.joinWaitlist(s, { email: 'nope' }), { ok: false, reason: 'email' });
  assert.equal((await C.joinWaitlist(s, 'old@client.com')).ok, true, 'an old client that sends only the email string still works');
  assert.equal(s._dump().waitlist[1].first_name, null);
});
test('LP4 invites left: 25 minus first-25 codes issued, never below zero; other codes do not count', async () => {
  const s = M.memoryStore();
  assert.equal(await C.invitesLeft(s), 25);
  await C.issueCodes(s, 3, Date.now(), undefined, 'board dinner', null, { first25: true });
  await C.issueCodes(s, 5, Date.now(), undefined, 'not first 25');
  assert.equal(await C.invitesLeft(s), 22);
  await C.issueCodes(s, 30, Date.now(), undefined, null, null, { first25: true });
  assert.equal(await C.invitesLeft(s), 0);
  const tagged = [...s._dump().invites.values()].filter(i => i.first25 === true).length;
  assert.equal(tagged, 33, 'positive control: the tag is stored');
});

// ---- The screen
async function open(q = '', { start = { ok: false, reason: 'expired' }, left = { left: 18 } } = {}) {
  const p = await browser.newPage(); const sent = { start: [], waitlist: [] };
  await p.route('**/api/invite/start', r => { sent.start.push(JSON.parse(r.request().postData())); r.fulfill({ contentType: 'application/json', body: JSON.stringify(start) }); });
  await p.route('**/api/waitlist', r => { sent.waitlist.push(JSON.parse(r.request().postData())); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  await p.route('**/api/invites-left', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(left) }));
  const by = process.env.BYPASS ? '&x-vercel-protection-bypass=' + process.env.BYPASS + '&x-vercel-set-bypass-cookie=true' : '';
  await p.goto(base + '/' + q + (q ? by : by.replace('&', '?')));
  await p.locator('#landing').waitFor({ state: 'visible', timeout: 15000 });
  await p.waitForTimeout(300);
  return { p, sent };
}
test('LP5 no code: the landing page, with the headline, the sample map, a code box and no Start', async () => {
  const { p, sent } = await open();
  const t = await p.locator('main').innerText();
  assert.match(t, /What's stalling the returns on your AI investment\?/);
  assert.match(t, /Your map/); assert.match(t, /Request an invite/);
  assert.ok(await p.locator('#landing input#ld-code').isVisible(), 'code box');
  assert.equal(await p.locator('#controls .btn', { hasText: /^Start$/ }).count(), 0, 'no Start');
  assert.equal(sent.start.length, 0, 'no code, so the server is not asked');
  assert.ok(!(await p.locator('#ld-banner').isVisible()), 'no expired banner without a code');
  await p.close();
});
test('LP6 the counter shows what the server says is left', async () => {
  const { p } = await open();
  assert.equal((await p.locator('#ld-left').innerText()).trim(), '18');
  assert.match(await p.locator('#ld-count').innerText(), /of 25 invites left/);
  await p.close();
});
test('LP6b with fewer than four invites out, the counter says "25 invites" and the date, with no count', async () => {
  const { p } = await open('', { left: { left: 25 } });
  assert.equal((await p.locator('#ld-left').innerText()).trim(), '');
  assert.match(await p.locator('#ld-count').innerText(), /25 invites in this group/);
  assert.match(await p.locator('#ld-count').innerText(), /Dec 18/);
  await p.close();
});
test('LP7 the counter hides its number when the server has no count', async () => {
  const { p } = await open('', { left: { left: null } });
  assert.equal((await p.locator('#ld-left').innerText()).trim(), '');
  assert.match(await p.locator('#ld-count').innerText(), /Dec 18/);
  await p.close();
});
test('LP8 zero left: the page says all 25 are out, and that codes already sent still work', async () => {
  const { p } = await open('', { left: { left: 0 } });
  assert.match(await p.locator('#landing').innerText(), /All 25 invites are out\. Codes already sent still work\./);
  await p.close();
});
test('LP9 a refused code shows the expired banner on the landing page', async () => {
  const { p, sent } = await open('?invite=ACDEFG');
  assert.equal(sent.start.length, 1, 'positive control: the code was checked');
  assert.ok(await p.locator('#ld-banner').isVisible());
  assert.match(await p.locator('#ld-banner').innerText(), /expired or already been used/);
  await p.close();
});
test('LP10 typing a code in the box opens the simulation link for that code, in capitals', async () => {
  const { p } = await open();
  await p.fill('#ld-code', 'acdefg'); await p.click('#ld-codeform button[type=submit]');
  await p.waitForURL(/\?invite=ACDEFG$/, { timeout: 5000 });
  await p.close();
});
test('LP11 a malformed code is caught on the page and never sent', async () => {
  const { p, sent } = await open();
  await p.fill('#ld-code', 'OOPS'); await p.click('#ld-codeform button[type=submit]');
  assert.match(await p.locator('#ld-codemsg').innerText(), /six letters and numbers/);
  assert.equal(sent.start.length, 0); assert.doesNotMatch(p.url(), /invite=/);
  await p.close();
});
test('LP12 the request form asks her questions, sends every answer, and thanks them', async () => {
  const { p, sent } = await open();
  await p.click('#ld-ask button[type=submit]');
  assert.equal(sent.waitlist.length, 0, 'an empty form is not sent');
  await p.fill('#ld-ask [name=first]', 'Dana'); await p.fill('#ld-ask [name=last]', 'Ruiz');
  await p.fill('#ld-ask [name=email]', 'dana@acme.com');
  await p.selectOption('#ld-ask [name=role]', 'CFO or finance');
  await p.selectOption('#ld-ask [name=leads]', "Yes, it's mine");
  await p.selectOption('#ld-ask [name=roi]', 'Yes, to my board or CEO');
  await p.fill('#ld-ask [name=why]', 'Board asked in October.');
  await p.fill('#ld-ask [name=via]', 'Pat');
  await p.click('#ld-ask button[type=submit]');
  await p.locator('#ld-done').waitFor({ state: 'visible', timeout: 5000 });
  assert.equal((await p.locator('#ld-done').innerText()).trim(), 'Got it. I reply within 24 hours. Check your inbox for a confirmation.');
  assert.deepEqual(sent.waitlist[0], { email: 'dana@acme.com', first: 'Dana', last: 'Ruiz', role: 'CFO or finance', leads: "Yes, it's mine", roi: 'Yes, to my board or CEO', why: 'Board asked in October.', via: 'Pat' });
  await p.close();
});

// Dec 8 (Melissa): her hero copy, the source for the 6%, the value stack, 15 minutes and the 30-minute debrief.
test('LP13 the hero is her copy, with a source note for the 6%', async () => {
  const { p } = await open();
  const t = await p.locator('#landing').innerText();
  assert.match(t, /The gap between AI and ROI is real, with only 6% of organizations seeing significant bottom-line results\.1? The issue isn't measurement\. It's front line barriers that keep organizations from seeing the return on AI\./);
  assert.match(t, /This simulation surfaces the specific barriers impacting your organization\. You customize the responses and walk away knowing where your AI integration efforts are hitting blocks and a map of what to change\. All in 15 minutes\./);
  assert.match(t, /Source: McKinsey, The State of AI 2026\./);
  await p.close();
});
test('LP14 the value stack: five items with their values, and "$1,075 value, $75 for this first group"', async () => {
  const { p } = await open();
  const t = await p.locator('#ld-value').innerText();
  for (const [k, v] of [['Assessment and personalized map', 245], ['30-minute debrief with Melissa and Liza', 450], ['Board-ready slide in your words', 175], ['45-day re-run to see if the barrier moved', 115], ['6-month Hyperadaptive Substack subscription', 90]]) { assert.ok(t.includes(k), k); assert.ok(t.includes('$' + v), k + ' $' + v); }
  assert.match(t, /\$1,075 value, \$75 for this first group/);
  await p.close();
});
test('LP15 15 minutes and a 30-minute debrief everywhere on the page; no 12 or 20 minutes', async () => {
  const { p } = await open();
  const t = await p.locator('#landing').innerText();
  assert.match(t, /30-minute debrief with me and Liza Ridgway/); assert.match(t, /Run your 15 minutes by then/);
  assert.doesNotMatch(t, /12 minutes|20 minutes|six minutes|Clarity Session|request a seat/i);
  await p.close();
});
