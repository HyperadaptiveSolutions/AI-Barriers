// Phase 2, R2 and R3 on the screen: a flag with no consumer is not a feature.
// Each test fixes what /api/sort answers and checks what the executive sees.
//   - barriers: the confirm screen, with exactly those boxes pre-ticked (R2);
//   - fallback: the topic's three typical answers as tick boxes, nothing
//     pre-ticked, no keyword guess (R3);
//   - ask: Melissa's follow-up question, once.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path'); const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
let base = process.env.BASE_URL, srv, browser;
test.before(async () => {
  browser = await chromium.launch();
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3108'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3108';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(async () => { await browser.close(); if (srv) process.kill(-srv.pid); });

// Start, step through the room, and type an answer to the first question.
async function typeFirstAnswer(reply, answer = 'Security reviews every request and it takes weeks', credit = null) {
  const p = await browser.newPage(); const sent = [];
  if (credit) await p.route('**/api/credit', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(credit) }));
  await p.route('**/api/sort', async r => { sent.push(JSON.parse(r.request().postData())); const body = typeof reply === 'function' ? reply(sent.length) : reply;
    if (body.__status) await r.fulfill({ status: body.__status, body: 'error' }); else await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }); });
  // Phase 3: the screen opens through the invite gate. These tests are about the sorter, so the gate says yes.
  await p.route('**/api/invite/start', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, inviter: null }) }));
  await p.goto(base + (process.env.BYPASS ? '/?invite=ACDEFG&x-vercel-protection-bypass=' + process.env.BYPASS + '&x-vercel-set-bypass-cookie=true' : '/?invite=ACDEFG'));
  for (let i = 0; i < 30 && !(await p.locator('#field').isVisible().catch(() => false)); i++) {
    if (await p.locator('.pk').first().isVisible().catch(() => false)) await p.locator('.pk').first().click();
    else await p.locator('#controls .btn.primary, #controls .btn').first().click();
    await p.waitForTimeout(250);
  }
  await p.fill('#field', answer); await p.press('#field', 'Enter'); await p.waitForTimeout(600);
  return { p, sent };
}
const boxes = async p => p.$$eval('#controls > .btn.chk', bs => bs.map(b => ({ text: b.innerText.split('\n')[0].trim(), on: b.getAttribute('aria-checked') === 'true' })));

test('barriers: the confirm screen shows, with exactly the proposed boxes ticked', async () => {
  const { p, sent } = await typeFirstAnswer({ result: 'barriers', barriers: ['governance', 'connectivity'] });
  assert.deepEqual(sent[0], { topic: 'rollout', answer: 'Security reviews every request and it takes weeks' });
  const b = await boxes(p); assert.equal(b.length, 5, 'five barrier boxes');
  assert.deepEqual(b.filter(x => x.on).map(x => x.text), ['Governance', 'Connectivity']);
  assert.match(await p.locator('main').innerText(), /Change it if I'm off\./);
  await p.close();
});
test('barriers: unticking a box changes what is kept (the executive decides)', async () => {
  const { p } = await typeFirstAnswer({ result: 'barriers', barriers: ['governance', 'connectivity'] });
  await p.locator('#controls > .btn.chk').nth(1).click(); await p.click('#controls > .btn.primary'); await p.waitForTimeout(400);
  const hit = await p.evaluate(() => window.__roi.G().stalls.map(s => s.hw)); assert.deepEqual(hit, ['governance']);
  await p.close();
});
test('fallback: the three typical answers as tick boxes, none pre-ticked, no keyword guess', async () => {
  const { p } = await typeFirstAnswer({ result: 'fallback' });
  const b = await boxes(p); assert.equal(b.length, 3);
  assert.deepEqual(b.map(x => x.text), ['We bought everyone a license and pointed them at some training.', 'IT ran it as a tool deployment. Security reviews each new use.', 'A few teams piloted it. The pilots went well and stayed where they were.']);
  assert.equal(b.filter(x => x.on).length, 0, 'something was pre-ticked');
  await p.locator('#controls > .btn.chk').nth(1).click(); await p.click('#controls > .btn.primary'); await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => window.__roi.G().stalls.map(s => s.hw)), ['governance', 'connectivity']);
  await p.close();
});
test('a failed request (500) also falls back to the typical answers', async () => {
  const { p } = await typeFirstAnswer({ __status: 500 });
  const b = await boxes(p); assert.equal(b.length, 3); assert.equal(b.filter(x => x.on).length, 0);
  await p.close();
});
test('ask: Melissa\'s follow-up question shows once, then the combined answer is sorted', async () => {
  const { p, sent } = await typeFirstAnswer(n => n === 1 ? { result: 'ask' } : { result: 'barriers', barriers: ['literacy'] }, 'We want everyone ten percent more productive');
  assert.match(await p.locator('main').innerText(), /Picture one person trying to get there\. What stops them\?/);
  await p.fill('#field', 'Nobody has shown them how'); await p.press('#field', 'Enter'); await p.waitForTimeout(600);
  assert.equal(sent.length, 2); assert.equal(sent[1].answer, 'We want everyone ten percent more productive Nobody has shown them how');
  assert.deepEqual((await boxes(p)).filter(x => x.on).map(x => x.text), ['Literacy']);
  await p.close();
});
test('ask twice: no second follow-up, the typical answers instead', async () => {
  const { p, sent } = await typeFirstAnswer({ result: 'ask' }, 'We want everyone ten percent more productive');
  await p.fill('#field', 'Productivity'); await p.press('#field', 'Enter'); await p.waitForTimeout(600);
  assert.equal(sent.length, 2); assert.equal((await boxes(p)).length, 3);
  await p.close();
});

// Credit first, then the catch (Melissa, Dec 10).
const CHAMPS = 'Champions and office hours where people demo their wins, but some resisters';
test('C6 credit: what is working shows first, their words as the headline, then the barriers', async () => {
  const { p } = await typeFirstAnswer({ result: 'barriers', barriers: ['literacy'] }, CHAMPS, { working: ['literacy'] });
  assert.equal((await p.locator('#say').innerText()).trim(), CHAMPS);
  assert.match(await p.locator('.win').innerText(), /What's working[\s\S]*Literacy[\s\S]*People are teaching each other/i);
  assert.equal(await p.locator('#controls .btn.chk').count(), 0, 'no tick boxes on the credit beat');
  await p.click('#controls .btn.primary'); await p.waitForTimeout(400);
  assert.match(await p.locator('#say').innerText(), /Here's where it can still catch\./);
  assert.deepEqual((await boxes(p)).filter(x => x.on).map(x => x.text), ['Literacy']);
  await p.close();
});
test('C7 no credit: straight to the barriers, only the proposed ones showing until asked', async () => {
  const { p } = await typeFirstAnswer({ result: 'barriers', barriers: ['governance'] }, undefined, { working: [] });
  assert.equal(await p.locator('.win').count(), 0);
  assert.equal(await p.locator('#controls > .btn.chk:visible').count(), 1);
  await p.click('.addmore'); await p.waitForTimeout(100);
  assert.equal(await p.locator('#controls > .btn.chk:visible').count(), 5);
  await p.locator('#controls > .btn.chk').nth(3).click(); await p.click('#controls > .btn.primary'); await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => window.__roi.G().stalls.map(s => s.hw)), ['governance', 'literacy']);
  await p.close();
});
test('C8 a failed credit call never shows an error and never blocks', async () => {
  const p0 = await typeFirstAnswer({ result: 'barriers', barriers: ['literacy'] }, CHAMPS, { __bad: true });
  assert.equal(await p0.p.locator('.win').count(), 0);
  assert.equal(await p0.p.locator('#controls > .btn.chk:visible').count(), 1);
  await p0.p.close();
});
test('C9 working and stuck on the same barrier: the box says partway, not the plain meaning', async () => {
  const { p } = await typeFirstAnswer({ result: 'barriers', barriers: ['literacy'] }, CHAMPS, { working: ['literacy'] });
  assert.match(await p.locator('.win').innerText(), /Literacy: started/i);
  await p.click('#controls .btn.primary'); await p.waitForTimeout(400);
  assert.match(await p.locator('#controls > .btn.chk[aria-checked="true"]').innerText(), /Partway: it hasn't reached everyone yet\./);
  await p.close();
});
