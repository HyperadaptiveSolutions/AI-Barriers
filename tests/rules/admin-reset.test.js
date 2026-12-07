// Admin password reset (Melissa, Dec 7): "Forgot password?" emails a one-time link to the admin address.
// Written before the code.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
let P, A, L; test.before(async () => {
  P = await import(path.join(ROOT, 'src', 'server', 'admin', 'password.mjs'));
  A = await import(path.join(ROOT, 'src', 'server', 'admin', 'core.mjs'));
  L = await import(path.join(ROOT, 'src', 'server', 'limits', 'core.mjs'));
});
const ORIGIN = 'https://roi.test', ADMIN = 'admin@co.test', SS = 's'.repeat(32), AS = 'a'.repeat(30);
const linkIn = (m) => (m.text.match(/https:\/\/roi\.test\/admin\/reset\?token=[A-Za-z0-9_-]{40,}/) || [])[0];
const tokenOf = (m) => new URL(linkIn(m)).searchParams.get('token');

test('M1 the reset email goes only to the admin address, with one link that lasts 30 minutes; no admin address, no email', async () => {
  const s = P.memoryAuthStore(), c = L.memoryCounter(), now = Date.now();
  const r = await P.requestReset(s, c, { adminEmail: ADMIN, origin: ORIGIN }, now);
  assert.equal(r.ok, true); assert.deepEqual(r.email.to, [ADMIN], 'only the admin address');
  assert.ok(linkIn(r.email), 'positive control: the link is in the email');
  assert.equal((r.email.text.match(/\/admin\/reset\?token=/g) || []).length, 1, 'one link');
  assert.match(r.email.text, /30 minutes/);
  assert.ok(r.email.html.includes(linkIn(r.email)), 'the HTML carries the same link');
  assert.deepEqual(await P.requestReset(s, c, { adminEmail: '', origin: ORIGIN }, now), { ok: false, reason: 'no_admin_email' });
  assert.deepEqual(await P.requestReset(s, c, { adminEmail: 'not an email', origin: ORIGIN }, now), { ok: false, reason: 'no_admin_email' });
});
test('M1 at most three reset emails an hour', async () => {
  const s = P.memoryAuthStore(), c = L.memoryCounter(), now = Date.now();
  for (let i = 0; i < 3; i++) assert.equal((await P.requestReset(s, c, { adminEmail: ADMIN, origin: ORIGIN }, now + i)).ok, true);
  assert.deepEqual(await P.requestReset(s, c, { adminEmail: ADMIN, origin: ORIGIN }, now + 10), { ok: false, reason: 'limit' });
  assert.equal((await P.requestReset(s, c, { adminEmail: ADMIN, origin: ORIGIN }, now + 61 * 60 * 1000)).ok, true, 'an hour later it works again');
});
test('M2 a link works once, and is dead after 30 minutes; a made-up link is refused', async () => {
  const s = P.memoryAuthStore(), c = L.memoryCounter(), now = Date.now();
  const t1 = tokenOf((await P.requestReset(s, c, { adminEmail: ADMIN, origin: ORIGIN }, now)).email);
  assert.deepEqual(await P.completeReset(s, { token: t1, password: 'correct horse battery', again: 'correct horse battery' }, now + 60 * 1000), { ok: true });
  assert.deepEqual(await P.completeReset(s, { token: t1, password: 'another long password', again: 'another long password' }, now + 120 * 1000), { ok: false, reason: 'used' });
  const t2 = tokenOf((await P.requestReset(s, c, { adminEmail: ADMIN, origin: ORIGIN }, now)).email);
  assert.deepEqual(await P.completeReset(s, { token: t2, password: 'correct horse battery', again: 'correct horse battery' }, now + 31 * 60 * 1000), { ok: false, reason: 'expired' });
  for (const bad of ['', 'x', 'A'.repeat(43), null, 42]) assert.equal((await P.completeReset(s, { token: bad, password: 'correct horse battery', again: 'correct horse battery' }, now)).reason, 'unknown');
});
test('M3 the password is at least 12 characters, typed twice, and stored hashed, never as text', async () => {
  const s = P.memoryAuthStore(), c = L.memoryCounter(), now = Date.now();
  const tok = async () => tokenOf((await P.requestReset(s, c, { adminEmail: ADMIN, origin: ORIGIN }, now)).email);
  assert.deepEqual(await P.completeReset(s, { token: await tok(), password: 'short', again: 'short' }, now), { ok: false, reason: 'too_short' });
  assert.deepEqual(await P.completeReset(s, { token: await tok(), password: 'correct horse battery', again: 'correct horse batterx' }, now), { ok: false, reason: 'mismatch' });
  const t = await tok();
  assert.deepEqual(await P.completeReset(s, { token: t, password: 'correct horse battery', again: 'correct horse battery' }, now), { ok: true }, 'a refused attempt does not spend the link');
  const row = await s.getPassword();
  assert.ok(row && row.hash, 'positive control: a password is stored');
  assert.ok(!row.hash.includes('correct horse battery'), 'never stored as text');
  assert.equal(await P.verifyPassword('correct horse battery', row.hash), true);
  assert.equal(await P.verifyPassword('correct horse batterx', row.hash), false);
});
test('M4 the new password signs in, ADMIN_SECRET still signs in, and every older session ends', async () => {
  const s = P.memoryAuthStore(), c = L.memoryCounter(), now = Date.now();
  const before = A.makeAdminToken(SS, AS, now, (await s.getPassword())?.version ?? 0);
  assert.equal(A.readAdminToken(SS, AS, before, now, 0), true, 'positive control: the old session works before the reset');
  const t = tokenOf((await P.requestReset(s, c, { adminEmail: ADMIN, origin: ORIGIN }, now)).email);
  await P.completeReset(s, { token: t, password: 'correct horse battery', again: 'correct horse battery' }, now);
  const v = (await s.getPassword()).version;
  assert.equal(A.readAdminToken(SS, AS, before, now, v), false, 'the old session is over');
  const ctr = L.memoryCounter(), go = (pw) => A.signIn(ctr, { visitor: 'v', password: pw, adminSecret: AS, passwordHash: s._hash() }, now);
  assert.deepEqual(await go('correct horse battery'), { ok: true });
  assert.deepEqual(await go(AS), { ok: true }, 'scripts and tests keep ADMIN_SECRET');
  assert.deepEqual(await go('wrong password here'), { ok: false, reason: 'wrong' });
});

let base = process.env.BASE_URL, srv;
test.before(async () => {
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3114'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3114';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(() => { if (srv) process.kill(-srv.pid); });
const H = { 'content-type': 'application/json', ...(process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {}) };
test('M5 the reset route refuses a made-up link, and the reset page is served (noindex)', async () => {
  assert.equal((await fetch(base + '/api/health', { headers: H })).status, 200, 'positive control: the server answers');
  const r = await fetch(base + '/api/admin/reset', { method: 'POST', headers: H, body: JSON.stringify({ token: 'A'.repeat(43), password: 'correct horse battery', again: 'correct horse battery' }) });
  assert.equal(r.status, 400); assert.deepEqual(await r.json(), { error: 'unknown' });
  const pg = await fetch(base + '/admin/reset?token=x', { headers: H }); assert.equal(pg.status, 200);
  assert.match(await pg.text(), /<meta name="robots" content="noindex, nofollow"/);
});
