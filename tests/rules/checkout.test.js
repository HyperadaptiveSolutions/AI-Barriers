// $75 checkout (Melissa, Dec 8). Payment unlocks the run: a code that needs payment opens no run and shows
// checkout; partner, comp, dev and re-run codes skip it; the webhook and the return page record one payment.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path'); const crypto = require('node:crypto'); const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
let C, M, S, E, base = process.env.BASE_URL, srv, browser;
const ON = { payments: true };
test.before(async () => {
  C = await import('../../src/server/invites/core.mjs'); M = await import('../../src/server/invites/memory-store.mjs');
  S = await import('../../src/server/payments/core.mjs'); E = await import('../../src/server/emails/core.mjs');
  browser = await chromium.launch();
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3116'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3116';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(async () => { await browser.close(); if (srv) process.kill(-srv.pid); });
const paid = (code, id = 'cs_test_' + crypto.randomBytes(8).toString('hex')) => ({ session_id: id, code, amount: 7500, currency: 'usd', status: 'paid', email: 'dana@acme.co', livemode: false, paid_at: new Date().toISOString() });

test('P1 with payments on, an ordinary code opens no run until it is paid; then it starts', async () => {
  const s = M.memoryStore(); const [code] = (await C.issueCodes(s, 1)).codes;
  const r = await C.startRun(s, code, Date.now(), ON);
  assert.equal(r.ok, false); assert.equal(r.reason, 'payment_required'); assert.equal(s._dump().runs.size, 0, 'no run, so no cookie and no sorter');
  assert.equal(await C.recordPayment(s, paid(code)), 'new');
  const ok = await C.startRun(s, code, Date.now(), ON); assert.equal(ok.ok, true, 'paid: the run starts');
});
test('P2 with payments off (no Stripe key), nothing changes: every code starts as before', async () => {
  const s = M.memoryStore(); const [code] = (await C.issueCodes(s, 1)).codes;
  assert.equal((await C.startRun(s, code)).ok, true);
});
test('P3 the map is refused for an unpaid code, even with a run id in hand', async () => {
  const s = M.memoryStore(); const [code] = (await C.issueCodes(s, 1)).codes;
  const r = await C.completeRun(s, { runId: 'x', code, firstName: 'Dana', email: 'dana@acme.co' }, Date.now(), undefined, ON);
  assert.deepEqual(r, { ok: false, reason: 'payment_required' });
  await C.recordPayment(s, paid(code));
  assert.equal((await C.completeRun(s, { runId: 'x', code, firstName: 'Dana', email: 'dana@acme.co' }, Date.now(), undefined, ON)).ok, true, 'positive control');
});
test('P4 partner codes skip payment, at hop 0 and hop 1; peer codes from an ordinary run pay', async () => {
  const s = M.memoryStore(); await C.addPartner(s, { slug: 'acme', name: 'Acme' });
  const [p0] = (await C.issuePartnerBatch(s, { partner: 'acme', session: 'Jan 14', count: 1 })).codes;
  assert.equal((await C.startRun(s, p0, Date.now(), ON)).ok, true, 'hop 0 free');
  const done = await C.completeRun(s, { code: p0, firstName: 'Ana', email: 'ana@acme.co' }, Date.now(), undefined, ON);
  assert.equal((await C.startRun(s, done.codes[0], Date.now(), ON)).ok, true, 'hop 1 free');
  const [o] = (await C.issueCodes(s, 1, Date.now(), undefined, null, null, { payExempt: true })).codes;
  const peer = (await C.completeRun(s, { code: o, firstName: 'Bo', email: 'bo@acme.co' }, Date.now(), undefined, ON)).codes[0];
  assert.equal((await C.startRun(s, peer, Date.now(), ON)).reason, 'payment_required', 'a peer invite pays');
});
test('P5 the admin flag makes a code free, and can take it back; dev codes never pay', async () => {
  const s = M.memoryStore(); const [code] = (await C.issueCodes(s, 1)).codes;
  assert.deepEqual(await C.setPayExempt(s, code.toLowerCase(), true), { ok: true });
  assert.equal((await C.startRun(s, code, Date.now(), ON)).ok, true);
  await C.setPayExempt(s, code, false); assert.equal((await C.startRun(s, code, Date.now(), ON)).reason, 'payment_required');
  assert.equal((await C.setPayExempt(s, 'ACDEFG', true)).ok, false, 'unknown code');
  s._dump().invites.set('DEVD9U', { code: 'DEVD9U', dev: true, owner: null, issued_at: '', expires_at: '2099-01-01', spent_at: null });
  assert.equal((await C.startRun(s, 'DEVD9U', Date.now(), { ...ON, allowDev: true })).ok, true);
});
test('P6 a payment is recorded once, whoever reports it first; a waiting buyer is not counted as guessing', async () => {
  const s = M.memoryStore(); const [code] = (await C.issueCodes(s, 1)).codes; const p = paid(code);
  assert.equal(await C.recordPayment(s, p), 'new'); assert.equal(await C.recordPayment(s, p), 'known'); assert.equal(s._dump().payments.size, 1);
  assert.equal(await C.recordPayment(s, { ...p, code: 'nope' }), 'bad');
  const [c2] = (await C.issueCodes(s, 1)).codes;
  for (let i = 0; i < 25; i++) await C.guardedStart(s, c2, 'v1', Date.now(), ON);
  await C.recordPayment(s, paid(c2)); assert.equal((await C.guardedStart(s, c2, 'v1', Date.now(), ON)).ok, true, 'still allowed after many checkout visits');
});
test('P7 payableCode: only a usable code that still needs payment can open checkout', async () => {
  const s = M.memoryStore(); const [code] = (await C.issueCodes(s, 1)).codes; const [free] = (await C.issueCodes(s, 1, Date.now(), undefined, null, null, { payExempt: true })).codes;
  assert.equal((await C.payableCode(s, code)).ok, true);
  assert.equal((await C.payableCode(s, free)).reason, 'not_needed');
  assert.equal((await C.payableCode(s, 'ACDEFG')).reason, 'unknown'); assert.equal((await C.payableCode(s, 'x')).reason, 'invalid');
  await C.recordPayment(s, paid(code)); assert.equal((await C.payableCode(s, code)).reason, 'not_needed', 'paid already');
});
test('P8 the webhook signature: right secret and fresh passes; wrong secret, tampering or a stale time fails', () => {
  const secret = 'whsec_test', body = JSON.stringify({ type: 'checkout.session.completed' }), t = Math.floor(Date.now() / 1000);
  const sig = (b, tt = t, k = secret) => `t=${tt},v1=${crypto.createHmac('sha256', k).update(`${tt}.${b}`).digest('hex')}`;
  assert.equal(S.verifyWebhook(body, sig(body), secret), true);
  assert.equal(S.verifyWebhook(body, sig(body, t, 'whsec_other'), secret), false);
  assert.equal(S.verifyWebhook(body + ' ', sig(body), secret), false);
  assert.equal(S.verifyWebhook(body, sig(body, t - 600), secret), false, 'replay after 5 minutes');
  assert.equal(S.verifyWebhook(body, null, secret), false); assert.equal(S.verifyWebhook(body, sig(body), null), false, 'no secret set: refuse');
});
test('P9 checkout carries the code and comes back to it; only a paid session becomes a payment', () => {
  const f = S.checkoutForm({ price: 'price_1', code: 'ACDEFG', origin: 'https://map.x' });
  assert.equal(f.get('mode'), 'payment'); assert.equal(f.get('metadata[code]'), 'ACDEFG'); assert.equal(f.get('line_items[0][price]'), 'price_1');
  assert.equal(f.get('success_url'), 'https://map.x/?invite=ACDEFG&paid={CHECKOUT_SESSION_ID}'); assert.equal(f.get('cancel_url'), 'https://map.x/?invite=ACDEFG&canceled=1');
  const sess = { object: 'checkout.session', id: 'cs_test_1', metadata: { code: 'ACDEFG' }, payment_status: 'paid', amount_total: 7500, currency: 'usd', customer_details: { email: 'a@b.co', name: 'A B' }, livemode: false };
  assert.deepEqual({ ...S.paymentFrom(sess), paid_at: 0 }, { session_id: 'cs_test_1', code: 'ACDEFG', amount: 7500, currency: 'usd', status: 'paid', email: 'a@b.co', name: 'A B', livemode: false, paid_at: 0 });
  assert.equal(S.paymentFrom({ ...sess, payment_status: 'unpaid' }), null);
  assert.equal(S.PRICE_LOOKUP, 'roi_exec_map_75'); assert.equal(S.PRODUCT_NAME, 'Finding the ROI in AI: Executive Map + Debrief');
});
test('P10 the value stack is Melissa\'s list, and it adds up to $1,075', () => {
  assert.deepEqual(E.VALUE.map(x => x[0]), ['Assessment and personalized map', '30-minute debrief with Melissa and Liza', 'Board-ready slide in your words', '45-day re-run to see if the barrier moved', '6-month Hyperadaptive Substack subscription']);
  assert.equal(E.VALUE.reduce((a, x) => a + x[1], 0), 1075); assert.equal(E.VALUE_LINE, '$1,075 value, $75 for this first group');
  const n = E.paymentNotice({ to: ['m@h.s'], name: 'Dana', email: 'dana@acme.co', code: 'ACDEFG', amount: 7500 });
  assert.match(n.text, /Comp a 6-month Substack subscription for dana@acme\.co/); assert.match(n.text, /\$75/);
});

// ---- Routes, on a build with payments off (no Stripe key in the test env)
const H = { 'content-type': 'application/json', ...(process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {}) };
test('P11 checkout is closed with payments off; the webhook refuses an unsigned call; the admin flag needs the admin', async () => {
  const h = await (await fetch(base + '/api/health', { headers: H })).json(); assert.equal(h.ok, true, 'positive control');
  if (!h.payments) assert.equal((await fetch(base + '/api/checkout', { method: 'POST', headers: H, body: '{"code":"ACDEFG"}' })).status, 404);
  assert.equal((await fetch(base + '/api/stripe/webhook', { method: 'POST', headers: H, body: '{"type":"checkout.session.completed"}' })).status, 400);
  assert.equal((await fetch(base + '/api/admin/pay-exempt', { method: 'POST', headers: H, body: '{"code":"ACDEFG","exempt":true}' })).status, 403);
});

// ---- The screen
async function openCheckout(q = '?invite=ACDEFG', reply = { ok: false, reason: 'payment_required', inviter: null }) {
  const p = await browser.newPage(); const sent = { checkout: [], confirm: [] };
  await p.route('**/api/invite/start', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(reply) }));
  await p.route('**/api/checkout', r => { sent.checkout.push(JSON.parse(r.request().postData())); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_x' }) }); });
  await p.route('**/api/checkout/confirm', r => { sent.confirm.push(JSON.parse(r.request().postData())); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  await p.route('https://checkout.stripe.com/**', r => r.fulfill({ contentType: 'text/html', body: '<p>stripe</p>' }));
  const by = process.env.BYPASS ? '&x-vercel-protection-bypass=' + process.env.BYPASS + '&x-vercel-set-bypass-cookie=true' : '';
  await p.goto(base + '/' + q + by);
  await p.locator('#paybtn').waitFor({ state: 'visible', timeout: 15000 });
  return { p, sent };
}
test('P12 a code that needs payment shows checkout: the five items, the $1,075 line, one Pay button, no Start, no waitlist', async () => {
  const { p } = await openCheckout(undefined, { ok: false, reason: 'payment_required', inviter: 'Marisol' });
  const t = await p.locator('main').innerText();
  assert.match(t, /One step before you start/); assert.match(t, /Marisol invited you/i);
  for (const [k, v] of [['Assessment and personalized map', 245], ['30-minute debrief with Melissa and Liza', 450], ['Board-ready slide in your words', 175], ['45-day re-run to see if the barrier moved', 115], ['6-month Hyperadaptive Substack subscription', 90]]) { assert.ok(t.includes(k), k); assert.ok(t.includes('$' + v), String(v)); }
  assert.match(t, /\$1,075 value, \$75 for this first group/); assert.match(t, /Secure checkout by Stripe/);
  assert.equal(await p.locator('#controls .btn', { hasText: /^Start$/ }).count(), 0); assert.equal(await p.locator('main input[type=email]').count(), 0);
  await p.close();
});
test('P13 Pay opens Stripe Checkout for this code', async () => {
  const { p, sent } = await openCheckout();
  await p.click('#paybtn'); await p.waitForURL(/checkout\.stripe\.com/, { timeout: 5000 });
  assert.deepEqual(sent.checkout, [{ code: 'ACDEFG' }]); await p.close();
});
test('P14 back from Stripe: the page confirms the session first; a canceled checkout says no charge was made', async () => {
  const back = await openCheckout('?invite=ACDEFG&paid=cs_test_abc', { ok: false, reason: 'payment_required', inviter: null });
  assert.deepEqual(back.sent.confirm, [{ code: 'ACDEFG', session: 'cs_test_abc' }]); assert.match(await back.p.locator('#paymsg').innerText(), /Payment received/); await back.p.close();
  const c = await openCheckout('?invite=ACDEFG&canceled=1');
  assert.match(await c.p.locator('#paymsg').innerText(), /No charge made\. Your code still works whenever you're ready\./); await c.p.close();
});
