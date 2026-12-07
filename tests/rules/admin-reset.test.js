// Admin accounts (Melissa, Dec 7): several admins, each with their own email and password, managed in the panel.
// "Forgot password?" emails a one-time link to that admin's own address. Written before the code.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
let P, A, L, I; test.before(async () => {
  P = await import(path.join(ROOT, 'src', 'server', 'admin', 'password.mjs'));
  A = await import(path.join(ROOT, 'src', 'server', 'admin', 'core.mjs'));
  L = await import(path.join(ROOT, 'src', 'server', 'limits', 'core.mjs'));
  I = await import(path.join(ROOT, 'src', 'server', 'invites', 'core.mjs'));
});
const ORIGIN = 'https://roi.test', OWNER = 'melissa@co.test', SS = 's'.repeat(32), AS = 'a'.repeat(30), PW = 'correct horse battery';
const linkIn = (m) => (m.text.match(/https:\/\/roi\.test\/admin\/reset\?token=[A-Za-z0-9_-]{40,}/) || [])[0];
const tokenOf = (m) => new URL(linkIn(m)).searchParams.get('token');
const setup = () => ({ s: P.memoryAccountStore(), c: L.memoryCounter(), now: Date.now() });
const forgot = (s, c, email, now, owners = [OWNER]) => P.requestReset(s, c, { email, ownerEmails: owners, origin: ORIGIN }, now);
async function ownerWithPassword(s, c, now) {
  const r = await forgot(s, c, OWNER, now); await P.completeReset(s, { token: tokenOf(r.email), password: PW, again: PW }, now);
  return P.findAdmin(s, OWNER);
}
async function addAdmin(s, c, by, email, name, now) {
  const r = await P.inviteAdmin(s, c, { by, email, name, origin: ORIGIN }, now); assert.equal(r.ok, true, JSON.stringify(r));
  await P.completeReset(s, { token: tokenOf(r.email), password: PW + ' ' + name, again: PW + ' ' + name }, now);
  return P.findAdmin(s, email);
}

test('M1 a reset link goes only to that admin\'s own address; an address that is not an admin gets nothing', async () => {
  const { s, c, now } = setup();
  const r = await forgot(s, c, ' Melissa@Co.test ', now);
  assert.equal(r.ok, true, 'the owner (ADMIN_EMAIL) is an admin from the start'); assert.deepEqual(r.email.to, [OWNER]);
  assert.ok(linkIn(r.email), 'positive control: the link is in the email');
  assert.equal((r.email.text.match(/\/admin\/reset\?token=/g) || []).length, 1); assert.match(r.email.text, /30 minutes/);
  assert.deepEqual(await forgot(s, c, 'stranger@co.test', now), { ok: false, reason: 'not_admin' });
  assert.deepEqual(await forgot(s, c, 'not an email', now), { ok: false, reason: 'email' });
  const fresh = setup(); assert.deepEqual(await forgot(fresh.s, fresh.c, OWNER, now, []), { ok: false, reason: 'not_admin' }, 'with no owner set and no admins, nobody');
});
test('M1 at most three reset emails an hour for one address', async () => {
  const { s, c, now } = setup();
  for (let i = 0; i < 3; i++) assert.equal((await forgot(s, c, OWNER, now + i)).ok, true);
  assert.deepEqual(await forgot(s, c, OWNER, now + 10), { ok: false, reason: 'limit' });
  assert.equal((await forgot(s, c, OWNER, now + 61 * 60 * 1000)).ok, true, 'an hour later it works again');
});
test('M2 a link works once, and is dead after 30 minutes; a made-up link is refused', async () => {
  const { s, c, now } = setup();
  const t1 = tokenOf((await forgot(s, c, OWNER, now)).email);
  assert.deepEqual(await P.completeReset(s, { token: t1, password: PW, again: PW }, now + 60e3), { ok: true });
  assert.deepEqual(await P.completeReset(s, { token: t1, password: PW + '!', again: PW + '!' }, now + 120e3), { ok: false, reason: 'used' });
  const t2 = tokenOf((await forgot(s, c, OWNER, now)).email);
  assert.deepEqual(await P.completeReset(s, { token: t2, password: PW, again: PW }, now + 31 * 60e3), { ok: false, reason: 'expired' });
  for (const bad of ['', 'x', 'A'.repeat(43), null, 42]) assert.equal((await P.completeReset(s, { token: bad, password: PW, again: PW }, now)).reason, 'unknown');
});
test('M3 a password is at least 12 characters, typed twice, and stored hashed, never as text', async () => {
  const { s, c, now } = setup();
  const tok = async () => tokenOf((await forgot(s, c, OWNER, now)).email);
  assert.deepEqual(await P.completeReset(s, { token: await tok(), password: 'short', again: 'short' }, now), { ok: false, reason: 'too_short' });
  assert.deepEqual(await P.completeReset(s, { token: await tok(), password: PW, again: PW + 'x' }, now), { ok: false, reason: 'mismatch' });
  const a = await ownerWithPassword(s, c, now);
  assert.ok(a && a.password_hash, 'positive control: a password is stored');
  assert.ok(!a.password_hash.includes(PW), 'never stored as text');
  assert.equal(await P.verifyPassword(PW, a.password_hash), true); assert.equal(await P.verifyPassword(PW + 'x', a.password_hash), false);
});
test('M4 each admin signs in with their own email and password; ADMIN_SECRET still works; a reset ends only that admin\'s older sessions', async () => {
  const { s, c, now } = setup();
  const mel = await ownerWithPassword(s, c, now), carol = await addAdmin(s, c, mel.id, 'carol@co.test', 'Carol', now);
  const ctr = L.memoryCounter(), go = (email, pw) => A.signIn(ctr, s, { visitor: 'v', email, password: pw, adminSecret: AS }, now);
  assert.equal((await go(OWNER, PW)).admin.id, mel.id);
  assert.equal((await go('CAROL@co.test', PW + ' Carol')).admin.id, carol.id);
  assert.deepEqual(await go('carol@co.test', PW), { ok: false, reason: 'wrong' }, 'Melissa\'s password does not open Carol\'s account');
  assert.deepEqual(await go('', AS), { ok: true, admin: null }, 'scripts and tests keep ADMIN_SECRET');
  const melTok = A.makeAdminToken(SS, AS, now, { a: mel.id, v: mel.version }), carolTok = A.makeAdminToken(SS, AS, now, { a: carol.id, v: carol.version });
  assert.ok(await A.sessionAdmin(s, SS, AS, carolTok, now), 'positive control: Carol is signed in');
  const t = tokenOf((await forgot(s, c, 'carol@co.test', now)).email); await P.completeReset(s, { token: t, password: PW + ' new', again: PW + ' new' }, now);
  assert.equal(await A.sessionAdmin(s, SS, AS, carolTok, now), null, 'Carol\'s older session ended');
  assert.equal((await A.sessionAdmin(s, SS, AS, melTok, now)).id, mel.id, 'Melissa stays signed in');
});
test('M6 adding an admin emails them, and only them, a link to set their password (72 hours); the same address twice is refused', async () => {
  const { s, c, now } = setup(); const mel = await ownerWithPassword(s, c, now);
  const r = await P.inviteAdmin(s, c, { by: mel.id, email: ' Liza@Co.test ', name: 'Liza', origin: ORIGIN }, now);
  assert.equal(r.ok, true); assert.deepEqual(r.email.to, ['liza@co.test']); assert.ok(linkIn(r.email), 'the link is in the email');
  assert.match(r.email.text, /72 hours/); assert.match(r.email.subject, /admin/i);
  assert.deepEqual(await P.completeReset(s, { token: tokenOf(r.email), password: PW, again: PW }, now + 71 * 3600e3), { ok: true });
  assert.deepEqual(await P.inviteAdmin(s, c, { by: mel.id, email: 'liza@co.test', name: 'Liza', origin: ORIGIN }, now), { ok: false, reason: 'exists' });
  for (const [email, name, reason] of [['nope', 'X', 'email'], ['x@co.test', '', 'name']]) assert.deepEqual(await P.inviteAdmin(s, c, { by: mel.id, email, name, origin: ORIGIN }, now), { ok: false, reason });
  assert.deepEqual((await P.listAdmins(s)).map((a) => a.email).sort(), ['liza@co.test', OWNER]);
});
test('M7 removing an admin ends their sessions and their sign-in; nobody can remove themselves, the owner, or the last admin', async () => {
  const { s, c, now } = setup();
  const mel = await ownerWithPassword(s, c, now), carol = await addAdmin(s, c, mel.id, 'carol@co.test', 'Carol', now);
  const carolTok = A.makeAdminToken(SS, AS, now, { a: carol.id, v: carol.version });
  assert.deepEqual(await P.removeAdmin(s, { by: carol.id, id: carol.id, ownerEmails: [OWNER] }, now), { ok: false, reason: 'self' });
  assert.deepEqual(await P.removeAdmin(s, { by: carol.id, id: mel.id, ownerEmails: [OWNER] }, now), { ok: false, reason: 'owner' });
  assert.deepEqual(await P.removeAdmin(s, { by: mel.id, id: carol.id, ownerEmails: [OWNER] }, now), { ok: true });
  assert.equal(await A.sessionAdmin(s, SS, AS, carolTok, now), null, 'her session ended');
  assert.deepEqual(await A.signIn(L.memoryCounter(), s, { visitor: 'v', email: 'carol@co.test', password: PW + ' Carol', adminSecret: AS }, now), { ok: false, reason: 'wrong' });
  assert.deepEqual(await forgot(s, c, 'carol@co.test', now), { ok: false, reason: 'not_admin' }, 'no reset link for a removed admin');
  assert.deepEqual((await P.listAdmins(s)).map((a) => a.email), [OWNER]);
  const solo = setup(); const only = await addAdmin(solo.s, solo.c, null, 'only@co.test', 'Only', solo.now);
  assert.deepEqual(await P.removeAdmin(solo.s, { by: null, id: only.id, ownerEmails: [] }, solo.now), { ok: false, reason: 'last' });
});
test('M8 codes and partner batches record which admin issued them', async () => {
  const s = (await import(path.join(ROOT, 'src', 'server', 'invites', 'memory-store.mjs'))).memoryStore();
  const r = await I.issueCodes(s, 2, Date.now(), undefined, 'Board dinner', 'carol@co.test'); assert.equal(r.ok, true);
  assert.equal((await s.getInvite(r.codes[0])).issued_by, 'carol@co.test');
  await I.addPartner(s, { slug: 'acme', name: 'Acme' });
  const b = await I.issuePartnerBatch(s, { partner: 'acme', session: 'Jan 14', count: 2, issuedBy: 'liza@co.test' }); assert.equal(b.ok, true);
  assert.equal((await s.getInvite(b.codes[0])).issued_by, 'liza@co.test');
  const plain = await I.issueCodes(s, 1); assert.equal((await s.getInvite(plain.codes[0])).issued_by ?? null, null, 'a script\'s code names nobody');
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
test('M5 the reset route refuses a made-up link, the admin list refuses without sign-in, and the reset page is served (noindex)', async () => {
  assert.equal((await fetch(base + '/api/health', { headers: H })).status, 200, 'positive control: the server answers');
  const r = await fetch(base + '/api/admin/reset', { method: 'POST', headers: H, body: JSON.stringify({ token: 'A'.repeat(43), password: PW, again: PW }) });
  assert.equal(r.status, 400); assert.deepEqual(await r.json(), { error: 'unknown' });
  assert.equal((await fetch(base + '/api/admin/admins', { headers: H })).status, 403);
  const f = await fetch(base + '/api/admin/forgot', { method: 'POST', headers: H, body: JSON.stringify({ email: 'stranger@example.com' }) });
  assert.equal(f.status, 200); assert.deepEqual(await f.json(), { ok: true }, 'the same answer whoever asks');
  const pg = await fetch(base + '/admin/reset?token=x', { headers: H }); assert.equal(pg.status, 200);
  assert.match(await pg.text(), /<meta name="robots" content="noindex, nofollow"/);
});
