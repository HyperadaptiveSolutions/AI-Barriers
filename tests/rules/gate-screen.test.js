// Phase 3, R5 on the screen: a flag with no consumer is not a feature.
// Each test fixes what /api/invite/start answers and checks what the visitor sees.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path'); const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
let base = process.env.BASE_URL, srv, browser;
test.before(async () => {
  browser = await chromium.launch();
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3109'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3109';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(async () => { await browser.close(); if (srv) process.kill(-srv.pid); });

async function openWith(reply, q = '?invite=ACDEFG') {
  const p = await browser.newPage(); const sent = [];
  await p.route('**/api/invite/start', r => { sent.push(JSON.parse(r.request().postData())); r.fulfill({ contentType: 'application/json', body: JSON.stringify(reply) }); });
  const by = process.env.BYPASS ? '&x-vercel-protection-bypass=' + process.env.BYPASS + '&x-vercel-set-bypass-cookie=true' : '';
  await p.goto(base + '/' + q + (q ? by : by.replace('&', '?')));
  // Wait for the gate to settle on one screen or the other.
  for (let i = 0; i < 40; i++) { if (await p.locator('main input[type=email], #controls .btn.primary').first().isVisible().catch(() => false)) break; await p.waitForTimeout(250); }
  await p.waitForTimeout(300);
  const text = await p.locator('main').innerText();
  const email = await p.locator('main input[type=email]').first().isVisible().catch(() => false);
  const start = await p.locator('#controls .btn', { hasText: /^Start$/ }).first().isVisible().catch(() => false);
  await p.close(); return { text, email, start, sent };
}

test('an accepted code opens the simulation, with a Start button and no waitlist', async () => {
  const r = await openWith({ ok: true, inviter: null });
  assert.equal(r.sent.length, 1); assert.equal(r.sent[0].code, 'ACDEFG');
  assert.ok(r.start, 'Start shows'); assert.ok(!r.email, 'no waitlist email box');
});
for (const reason of ['expired', 'spent', 'unknown', 'invalid']) {
  test(`a refused code (${reason}) shows the waitlist and no way to start`, async () => {
    const r = await openWith({ ok: false, reason });
    assert.equal(r.sent.length, 1, 'positive control: the code was checked');
    assert.ok(r.email, 'waitlist email box'); assert.ok(!r.start, 'no Start'); assert.match(r.text, /invite/i);
  });
}
test('no code at all: the waitlist, and the server is not even asked', async () => {
  const r = await openWith({ ok: true, inviter: null }, '');
  assert.equal(r.sent.length, 0); assert.ok(r.email); assert.ok(!r.start);
});
test('the inviter name shows only when the server sends it', async () => {
  const yes = await openWith({ ok: true, inviter: 'Marisol' }); assert.match(yes.text, /Marisol invited you/i);
  const no = await openWith({ ok: true, inviter: null }); assert.ok(no.start, 'positive control: opening rendered'); assert.doesNotMatch(no.text, /invited you/i);
});

// Dec 8: a code that still needs its $75 shows checkout, never the run and never the waitlist.
test('a code that needs payment shows checkout: no Start, no waitlist', async () => {
  const r = await openWith({ ok: false, reason: 'payment_required', inviter: null });
  assert.equal(r.sent.length, 1, 'positive control: the code was checked');
  assert.ok(!r.start, 'no Start'); assert.ok(!r.email, 'no waitlist'); assert.match(r.text, /Pay \$75 and start/);
});
