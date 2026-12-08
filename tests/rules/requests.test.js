// Invite requests (Melissa, Dec 8): an automatic "Got it" to the requester, and an approval email with their code
// when Melissa approves them in admin. Copy approved in the checkout thread, Dec 8.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
let C, M, E, base = process.env.BASE_URL, srv;
test.before(async () => {
  C = await import('../../src/server/invites/core.mjs'); M = await import('../../src/server/invites/memory-store.mjs'); E = await import('../../src/server/emails/core.mjs');
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3117'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3117';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(() => { if (srv) process.kill(-srv.pid); });
const clean = (t) => assert.doesNotMatch(t, /—|headwind|clarity session|request a seat/i);

test('R1 the request confirmation: "Got it. Melissa replies within 24 hours", her words, from her address, HTML and text', () => {
  const m = E.requestConfirmEmail({ email: 'dana@acme.co', first_name: 'Dana' });
  assert.equal(m.subject, 'Got it. Melissa replies within 24 hours'); assert.deepEqual(m.to, ['dana@acme.co']);
  assert.match(m.from, /^Melissa M\. Reeve <map@notification\.hyperadaptive\.solutions>$/);
  assert.equal(m.text, "Hi Dana,\n\nGot it. Thanks for requesting an invite to Finding the ROI in AI.\n\nI read every request myself and reply within 24 hours. If it's a yes, you'll get your code and a link to start.\n\nMelissa");
  assert.match(m.html, /<img src="https:\/\/map\.hyperadaptive\.solutions\/img\/logo\.png"/); assert.match(m.html, /Aileron/); assert.match(m.html, /max-width:600px/);
  clean(m.text + m.html);
  assert.match(E.requestConfirmEmail({ email: 'a@b.co' }).text, /^Hi,\n/, 'no first name: "Hi,"');
  assert.ok(E.requestConfirmEmail({ email: 'a@b.co', first_name: '<b>x</b>' }).html.includes('&lt;b&gt;x'), 'escaped');
});
test('R2 the approval email: code, a Start button, 15 minutes, the $75 note, and the code\'s real last day', () => {
  const m = E.approvalEmail({ email: 'dana@acme.co', first_name: 'Dana', code: 'ACDEFG', link: 'https://map.x/?invite=ACDEFG', expires_at: '2027-01-10T07:00:00.000Z', payExempt: false });
  assert.equal(m.subject, "You're in: your code for Finding the ROI in AI");
  assert.match(m.text, /You're in\. Your code is ACDEFG\./); assert.match(m.text, /Start your run: https:\/\/map\.x\/\?invite=ACDEFG/);
  assert.match(m.text, /It takes 15 minutes\. When you start, there's a one-time \$75 fee for this first group\./); assert.match(m.text, /\(\$1,075 value\.\)/);
  assert.match(m.text, /Your code works once, through January 9\./); assert.match(m.html, /href="https:\/\/map\.x\/\?invite=ACDEFG"/);
  const free = E.approvalEmail({ email: 'a@b.co', first_name: 'Al', code: 'ACDEFG', link: 'https://x', expires_at: '2027-02-01T12:00:00.000Z', payExempt: true });
  assert.match(free.text, /It takes 15 minutes, and your debrief with me and Liza is included\./); assert.doesNotMatch(free.text, /\$75/);
  assert.match(free.text, /through February 1\./); clean(m.text + m.html);
});
test('R3 approving a request issues one First 25 code noted with their name, marks the row, and never twice', async () => {
  const s = M.memoryStore(); await C.joinWaitlist(s, { email: 'Dana@Acme.co', first: 'Dana', last: 'Ruiz' });
  const r = await C.approveRequest(s, { email: 'dana@acme.co', issuedBy: 'melissa@h.s' }, Date.parse('2026-12-09T00:00:00Z'));
  assert.equal(r.ok, true); const inv = s._dump().invites.get(r.code);
  assert.equal(inv.first25, true); assert.equal(inv.note, 'Request: Dana Ruiz'); assert.equal(inv.issued_by, 'melissa@h.s'); assert.notEqual(inv.pay_exempt, true, 'pays by default');
  assert.equal(r.expires_at, '2027-01-10T07:00:00.000Z'); assert.equal(s._dump().waitlist[0].approved_code, r.code);
  const again = await C.approveRequest(s, { email: 'dana@acme.co' }); assert.equal(again.ok, false); assert.equal(again.reason, 'already'); assert.equal(again.code, r.code);
  assert.equal(await C.invitesLeft(s), 24, 'counts against the 25');
  assert.equal((await C.approveRequest(s, { email: 'nobody@acme.co' })).reason, 'unknown'); assert.equal((await C.approveRequest(s, { email: 'x' })).reason, 'email');
  await C.joinWaitlist(s, { email: 'comp@acme.co', first: 'Cy' });
  const comp = await C.approveRequest(s, { email: 'comp@acme.co', payExempt: true }); assert.equal(s._dump().invites.get(comp.code).pay_exempt, true, 'No payment tick');
});
const H = { 'content-type': 'application/json', ...(process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {}) };
test('R4 the approve route is admin only; the waitlist route sends the confirmation (wired)', async () => {
  assert.equal((await fetch(base + '/api/health', { headers: H })).status, 200, 'positive control');
  assert.equal((await fetch(base + '/api/admin/requests/approve', { method: 'POST', headers: H, body: '{"email":"a@b.co"}' })).status, 403);
  const src = require('node:fs').readFileSync(path.join(ROOT, 'src/app/api/waitlist/route.ts'), 'utf8');
  assert.match(src, /requestConfirmEmail\(r\.row\)/); assert.match(src, /sendable\(r\.row\.email\)/);
});
