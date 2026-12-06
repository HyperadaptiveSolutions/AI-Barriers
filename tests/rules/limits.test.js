// Spend limits (Dec 6, Melissa's order: spend limits first). Written before the code.
// The sorter costs a Claude call and the map costs an email, so both are capped.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
const MIN = 60 * 1000, T0 = Date.parse('2027-01-10T15:00:00Z');
let L; test.before(async () => { L = await import(path.join(ROOT, 'src', 'server', 'limits', 'core.mjs')); });

test('a counter allows up to its limit inside the window, then refuses', async () => {
  const s = L.memoryCounter(); const rule = [{ key: 'run:a', limit: 3, windowMin: 60 }];
  for (let i = 0; i < 3; i++) assert.deepEqual(await L.take(s, 'sort', rule, T0 + i), { ok: true }, 'call ' + i);
  assert.deepEqual(await L.take(s, 'sort', rule, T0 + 5), { ok: false, key: 'run:a' });
});
test('the window slides: old calls stop counting', async () => {
  const s = L.memoryCounter(); const rule = [{ key: 'v:x', limit: 1, windowMin: 15 }];
  assert.equal((await L.take(s, 'sort', rule, T0)).ok, true);
  assert.equal((await L.take(s, 'sort', rule, T0 + 14 * MIN)).ok, false, 'positive control: still inside the window');
  assert.equal((await L.take(s, 'sort', rule, T0 + 16 * MIN)).ok, true);
});
test('any rule can refuse, and a refused call is not counted', async () => {
  const s = L.memoryCounter(); const rules = [{ key: 'run:a', limit: 5, windowMin: 60 }, { key: 'all', limit: 2, windowMin: 1440 }];
  assert.equal((await L.take(s, 'sort', rules, T0)).ok, true); assert.equal((await L.take(s, 'sort', rules, T0)).ok, true);
  assert.deepEqual(await L.take(s, 'sort', rules, T0), { ok: false, key: 'all' });
  assert.equal(await s.count('sort', 'run:a', new Date(T0 - MIN).toISOString()), 2, 'the refused call left no trace');
});
test('buckets are separate', async () => {
  const s = L.memoryCounter(); const rule = [{ key: 'all', limit: 1, windowMin: 60 }];
  assert.equal((await L.take(s, 'sort', rule, T0)).ok, true); assert.equal((await L.take(s, 'email', rule, T0)).ok, true);
});
test('the shipped limits: sorter per run, per visitor and per day; email per day; waitlist per visitor', () => {
  const r = L.sortRules({ run: 'R', visitor: 'V' });
  assert.deepEqual(r.map(x => [x.key, x.limit, x.windowMin]), [['run:R', 40, 1440], ['visitor:V', 200, 60], ['all', 3000, 1440]]);
  assert.deepEqual(L.sortRules({ run: 'R', visitor: null }).map(x => x.key), ['run:R', 'all'], 'no IP, no visitor rule');
  // Dec 6: 80 a day by default, under the Resend free plan's 100 (Melissa stays on free for now).
  assert.deepEqual(L.emailRules().map(x => [x.key, x.limit, x.windowMin]), [['all', 80, 1440]]);
  assert.equal(L.emailRules(400)[0].limit, 400, 'raised by EMAIL_DAILY_CAP after an upgrade');
  assert.deepEqual(L.waitlistRules('V').map(x => [x.key, x.limit, x.windowMin]), [['visitor:V', 5, 60]]);
});

// The route: the sorter only answers inside a run (or for the admin's golden test).
let base = process.env.BASE_URL, srv;
test.before(async () => {
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3110'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3110';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(() => { if (srv) process.kill(-srv.pid); });
const post = (p, body, headers = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {}), ...headers }, body: JSON.stringify(body) });
test('the sorter refuses a call from outside a run, before any model call', async () => {
  const health = await fetch(base + '/api/health', { headers: process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {} });
  assert.equal(health.status, 200, 'positive control: the server answers');
  const r = await post('/api/sort', { topic: 'rollout', answer: 'Security reviews every request' });
  assert.equal(r.status, 401); assert.deepEqual(await r.json(), { error: 'no_session' });
});
