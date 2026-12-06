// The admin panel (Dec 6): sign-in, lockout and CSV. Written before the code.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
let A, C, L; test.before(async () => {
  A = await import(path.join(ROOT, 'src', 'server', 'admin', 'core.mjs'));
  C = await import(path.join(ROOT, 'src', 'admin', 'csv.mjs'));
  L = await import(path.join(ROOT, 'src', 'server', 'limits', 'core.mjs'));
});
const SS = 's'.repeat(32), AS = 'a'.repeat(30);

test('the admin token is signed, expires after 8 hours, and dies when the admin secret changes', () => {
  const now = Date.now(), t = A.makeAdminToken(SS, AS, now);
  assert.equal(A.readAdminToken(SS, AS, t, now + 1000), true, 'positive control');
  assert.equal(A.readAdminToken(SS, AS, t, now + 8 * 3600 * 1000 + 1), false, 'expired');
  assert.equal(A.readAdminToken(SS, AS + 'x', t, now), false, 'a new admin secret signs everyone out');
  const [body, sig] = t.split('.'); const forged = Buffer.from(JSON.stringify({ k: 'admin', exp: now + 1e12 })).toString('base64url');
  assert.equal(A.readAdminToken(SS, AS, forged + '.' + sig, now), false, 'tampered');
  for (const bad of [null, '', 'x', body, '.' + sig]) assert.equal(A.readAdminToken(SS, AS, bad, now), false);
  assert.match(A.adminCookie(t, true), /HttpOnly; SameSite=Strict; Max-Age=28800; Secure$/);
});
test('L6 five wrong passwords in 15 minutes lock that visitor out, even with the right one; others are unaffected', async () => {
  const store = L.memoryCounter(), now = Date.now(), go = (pw, v = 'v1', t = now) => A.signIn(store, { visitor: v, password: pw, adminSecret: AS }, t);
  assert.deepEqual(await go(AS), { ok: true }, 'positive control: the right password works');
  for (let i = 0; i < 5; i++) assert.deepEqual(await go('wrong' + i), { ok: false, reason: 'wrong' });
  assert.deepEqual(await go(AS), { ok: false, reason: 'locked' }, 'locked, even with the right password');
  assert.deepEqual(await go(AS, 'v2'), { ok: true }, 'another visitor is not locked');
  assert.deepEqual(await go(AS, 'v1', now + 16 * 60 * 1000), { ok: true }, 'the lock lifts after 15 minutes');
  for (const bad of [undefined, 42, '', AS + ' ']) assert.equal((await A.signIn(L.memoryCounter(), { visitor: 'v', password: bad, adminSecret: AS })).ok, false);
});
test('CSV: quoted where needed, and a cell a participant typed can never run as a spreadsheet formula', () => {
  const out = C.toCsv(['a', 'b'], [['=HYPERLINK("x")', 'plain'], ['say "hi", ok', ['governance', 'literacy']], ['+1', '-2'], ['@cmd', null]]);
  assert.equal(out, 'a,b\r\n"\'=HYPERLINK(""x"")",plain\r\n"say ""hi"", ok",governance; literacy\r\n\'+1,\'-2\r\n\'@cmd,\r\n');
});

let base = process.env.BASE_URL, srv;
test.before(async () => {
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3113'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3113';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(() => { if (srv) process.kill(-srv.pid); });
const H = { 'content-type': 'application/json', ...(process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {}) };
test('the admin lists refuse without the credential, and a forged cookie is refused too', async () => {
  assert.equal((await fetch(base + '/api/health', { headers: H })).status, 200, 'positive control: the server answers');
  for (const p of ['/api/admin/codes', '/api/admin/leads']) {
    assert.equal((await fetch(base + p, { headers: H })).status, 403, p);
    assert.equal((await fetch(base + p, { headers: { ...H, cookie: 'roi_admin=eyJrIjoiYWRtaW4iLCJleHAiOjk5OTk5OTk5OTk5OTl9.forged' } })).status, 403, p + ' forged');
  }
  const r = await fetch(base + '/api/admin/login', { method: 'POST', headers: H, body: JSON.stringify({ password: 'wrong' }) });
  assert.equal(r.status, 401); assert.equal(r.headers.get('set-cookie'), null, 'no cookie for a wrong password');
});
test('/admin is served, and tells search engines to stay out', async () => {
  const r = await fetch(base + '/admin', { headers: H }); assert.equal(r.status, 200);
  assert.match(await r.text(), /<meta name="robots" content="noindex, nofollow"/);
});
