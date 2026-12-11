// "My read" on the screen (Melissa, Dec 11). Each test fixes what /api/sort,
// /api/credit and /api/read answer, and checks what the executive sees.
// A flag with no consumer is not a feature: "no substance" must change the screen.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path'); const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
let base = process.env.BASE_URL, srv, browser;
test.before(async () => {
  browser = await chromium.launch();
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3119'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3119';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(async () => { await browser.close(); if (srv) process.kill(-srv.pid); });

const LONG = "Okay so the board meeting is in March and, um, we did a survey, people said they save maybe three to five hours a week, IT gave me license counts, and the legal team cut review time in half, but the data lives in like six systems so I can't tie any of it to margin.";
const GIST = "the data lives in like six systems so I can't tie any of it to margin";
const LINE = "You have real proof in legal. What you can't do yet is connect it to margin.";
const READ = { substance: true, gist: GIST, reflection: LINE, phrases: { connectivity: 'the data lives in like six systems' } };
const fix = (body) => async r => { const b = typeof body === 'function' ? body(JSON.parse(r.request().postData())) : body;
  if (b && b.__status) return r.fulfill({ status: b.__status, body: 'error' }); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(b) }); };

async function answer({ sort, credit = { working: [] }, read, text = LONG }) {
  const p = await browser.newPage(); const sent = { sort: [], read: [] };
  await p.route('**/api/sort', async r => { sent.sort.push(JSON.parse(r.request().postData())); return fix(sort)(r); });
  await p.route('**/api/credit', fix(credit));
  await p.route('**/api/read', async r => { sent.read.push(JSON.parse(r.request().postData())); return fix(read)(r); });
  await p.route('**/api/invite/start', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, inviter: null }) }));
  await p.goto(base + (process.env.BYPASS ? '/?invite=ACDEFG&x-vercel-protection-bypass=' + process.env.BYPASS + '&x-vercel-set-bypass-cookie=true' : '/?invite=ACDEFG'));
  for (let i = 0; i < 30 && !(await p.locator('#field').isVisible().catch(() => false)); i++) {
    if (await p.locator('.pk').first().isVisible().catch(() => false)) await p.locator('.pk').first().click();
    else await p.locator('#controls .btn.primary, #controls .btn').first().click();
    await p.waitForTimeout(250);
  }
  await p.fill('#field', text); await p.press('#field', 'Enter'); await p.waitForTimeout(700);
  return { p, sent };
}
const boxes = async p => p.$$eval('#controls > .btn.chk', bs => bs.filter(b => !b.hidden).map(b => ({ name: b.querySelector('span').firstChild.textContent.trim(), small: b.querySelector('small').innerText.trim(), on: b.getAttribute('aria-checked') === 'true' })));

test('RS1 no credit: the written read heads the confirm screen, Melissa\'s line under it, their key words quoted, the whole answer one tap away', async () => {
  const { p } = await answer({ sort: { result: 'barriers', barriers: ['connectivity'] }, read: READ });
  assert.equal((await p.locator('#say').innerText()).trim(), LINE);
  assert.match(await p.locator('main').innerText(), /Here's where it can still catch\./);
  assert.equal(await p.locator('#controls > .btn.chk:visible').count(), 1, 'no extra beat: the boxes are on this screen');
  const q = p.locator('blockquote.said p');
  assert.equal((await q.innerText()).trim(), '“' + GIST + '” …');
  await q.click();
  assert.equal((await q.innerText()).trim(), LONG);
  await p.close();
});
test('RS2 each proposed barrier shows the exact words behind it; one without words shows its meaning', async () => {
  const { p } = await answer({ sort: { result: 'barriers', barriers: ['connectivity', 'process'] }, read: READ });
  assert.deepEqual(await boxes(p), [
    { name: 'Connectivity', small: '“the data lives in like six systems”', on: true },
    { name: 'Process reinvention', small: 'Whether the work itself gets redesigned.', on: true }]);
  await p.close();
});
test('RS3 with credit: the written read heads the credit beat, shown once; "Partway" still wins over their words on the box', async () => {
  const { p } = await answer({ sort: { result: 'barriers', barriers: ['connectivity'] }, credit: { working: ['connectivity'] }, read: READ });
  assert.equal((await p.locator('#say').innerText()).trim(), LINE);
  assert.match(await p.locator('.win').innerText(), /Connectivity: started/);
  await p.click('#controls .btn.primary'); await p.waitForTimeout(400);
  assert.equal((await p.locator('#say').innerText()).trim(), "Here's where it can still catch.");
  assert.match((await boxes(p))[0].small, /^Partway:/);
  await p.close();
});
test('RS4 an answer with nothing in it gets a follow-up, not "Handled"; the second answer is read and sorted', async () => {
  const { p, sent } = await answer({ text: 'Badly.',
    sort: b => b.answer === 'Badly.' ? { result: 'barriers', barriers: [] } : { result: 'barriers', barriers: ['literacy'] },
    read: b => b.answer === 'Badly.' ? { substance: false, gist: '', reflection: '', phrases: {} } : { substance: true, gist: '', reflection: 'Licenses went out and use never followed.', phrases: { literacy: 'nobody uses it' } } });
  assert.equal((await p.locator('#say').innerText()).trim(), "Tell me a little more. What's actually happening with it?");
  await p.fill('#field', 'We bought licenses and nobody uses it'); await p.press('#field', 'Enter'); await p.waitForTimeout(700);
  assert.equal(sent.sort.at(-1).answer, 'Badly. We bought licenses and nobody uses it');
  assert.equal((await p.locator('#say').innerText()).trim(), 'Licenses went out and use never followed.');
  assert.deepEqual(await boxes(p), [{ name: 'Literacy', small: '“nobody uses it”', on: true }]);
  await p.close();
});
test('RS5 still nothing after the follow-up: the three typical answers, never a loop', async () => {
  const { p } = await answer({ text: 'Badly.', sort: { result: 'barriers', barriers: [] }, read: { substance: false, gist: '', reflection: '', phrases: {} } });
  await p.fill('#field', 'Pass'); await p.press('#field', 'Enter'); await p.waitForTimeout(700);
  assert.equal(await p.locator('#controls > .btn.chk').count(), 3);
  await p.close();
});
test('RS6 a failed read never shows an error: their own words, as before', async () => {
  const { p } = await answer({ sort: { result: 'barriers', barriers: ['connectivity'] }, read: { __status: 500 } });
  assert.match(await p.locator('#say').innerText(), /Here's where it can still catch\./);
  assert.equal((await p.locator('blockquote.said p').innerText()).trim(), LONG);
  assert.deepEqual((await boxes(p))[0].small, 'Whether AI can reach the systems and data it needs.');
  await p.close();
});
test('RS7 "Three weeks later" echoes their key words, and the map keeps the whole answer', async () => {
  const { p } = await answer({ sort: { result: 'barriers', barriers: ['connectivity'] }, read: READ });
  await p.click('#controls > .btn.primary'); await p.waitForTimeout(500);
  assert.match(await p.locator('main').innerText(), new RegExp('You said: ' + GIST.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.deepEqual(await p.evaluate(() => window.__roi.G().stalls.map(s => s.said)), [LONG]);
  await p.close();
});
