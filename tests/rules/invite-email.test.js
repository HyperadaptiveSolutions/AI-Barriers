// Melissa's ending (Dec 6): on the email screen the executive can send the simulation to up to two people.
// Written before the code. The app emails each person one of the executive's two codes, naming the sender.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
let E; test.before(async () => { E = await import(path.join(ROOT, 'src', 'server', 'invites', 'email.mjs')); });

test('up to two addresses, trimmed, deduplicated, never the sender\'s own', () => {
  assert.deepEqual(E.parseInviteEmails({ emails: [' a@co.com ', 'B@co.com'] }, 'me@co.com'), { ok: true, emails: ['a@co.com', 'b@co.com'] });
  assert.deepEqual(E.parseInviteEmails({ emails: ['a@co.com', 'A@co.com', ''] }, 'me@co.com'), { ok: true, emails: ['a@co.com'] });
  assert.equal(E.parseInviteEmails({ emails: ['me@co.com'] }, 'ME@co.com').ok, false, 'not to yourself');
  for (const b of [{}, { emails: [] }, { emails: ['a@co.com', 'b@co.com', 'c@co.com'] }, { emails: ['not an email'] }, { emails: [42] }, null])
    assert.equal(E.parseInviteEmails(b, 'me@co.com').ok, false, JSON.stringify(b));
});
test('the invite email names the sender, carries one link, and comes from Melissa\'s sending address', () => {
  const m = E.inviteEmail({ to: 'a@co.com', first: 'Dana', last: 'Reyes', link: 'https://x.test/?invite=ABC234' });
  assert.deepEqual(m.to, ['a@co.com']);
  assert.match(m.from, /@notification\.hyperadaptive\.solutions>$/);
  assert.match(m.subject, /Dana Reyes/);
  for (const body of [m.text, m.html]) { assert.ok(body.includes('https://x.test/?invite=ABC234'), 'positive control: the link is in the body'); assert.ok(body.includes('Dana')); }
  assert.doesNotMatch(m.text + m.html + m.subject, /headwind|—/i, 'R4 lint: barriers, no em dashes');
  assert.match(m.text, /15-minute simulation/, 'the run is 15 minutes (Dec 8)');
  assert.match(E.inviteEmail({ to: 'a@co.com', first: 'D', link: 'https://x', expires_at: '2027-01-10T07:00:00.000Z' }).text, /Your link works once, through January 9:/);
});
test('the sender\'s name is escaped in the HTML', () => {
  const m = E.inviteEmail({ to: 'a@co.com', first: '<b>Dana</b>', last: '', link: 'https://x.test/?invite=ABC234' });
  assert.ok(m.html.includes('&lt;b&gt;Dana&lt;/b&gt;')); assert.ok(!m.html.includes('<b>Dana</b>'));
});
test('at most two invite emails per run, and the app-wide daily ceiling applies', () => {
  const r = E.inviteEmailRules({ run: 'R', cap: 80 });
  assert.deepEqual(r.map(x => [x.key, x.limit]), [['run:R', 2], ['all', 80]]);
});

let base = process.env.BASE_URL, srv;
test.before(async () => {
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3112'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3112';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(() => { if (srv) process.kill(-srv.pid); });
const H = { 'content-type': 'application/json', ...(process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {}) };
test('/api/invite/send refuses outside a finished run', async () => {
  assert.equal((await fetch(base + '/api/health', { headers: H })).status, 200, 'positive control: the server answers');
  const r = await fetch(base + '/api/invite/send', { method: 'POST', headers: H, body: JSON.stringify({ emails: ['a@co.com'] }) });
  assert.equal(r.status, 401);
});
test('/api/map/pdf refuses outside a finished run', async () => {
  const r = await fetch(base + '/api/map/pdf', { method: 'POST', headers: H, body: JSON.stringify({ title: 'x' }) });
  assert.equal(r.status, 401);
});

// The map PDF (Melissa's ending, Dec 6).
let P; test.before(async () => { P = await import(path.join(ROOT, 'src', 'server', 'map', 'pdf.mjs')); });
const SAMPLE = { by: 'Dana Reyes, Acme', date: 'December 6, 2026', lead: 'Start with AI Councils.', board: 'We know where the return is stuck.', decision: 'AI Councils. Because approvals wait months.',
  rows: [{ bar: 'Governance', means: 'Who decides.', items: ['Your rollout. You said: security reviews every request'], cost: 'Six weeks per request.', clear: 'A council that meets twice a month.', called: 'AI Councils', calledUrl: 'https://hyperadaptive.solutions/programs/governance-network', have: '', ex: '' }],
  system: [{ name: 'AI Councils', text: 'Not yet' }], star: '', starNote: 'There isn\'t one people can repeat yet.', open: [], fine: '',
  programs: [{ k: 'Governance', name: 'Governance Network Workshop', href: 'https://hyperadaptive.solutions/programs/governance-network' }, { k: 'Bad', name: 'Evil', href: 'https://evil.test/x' }],
  book: 'https://cal.com/melissa.m.reeve/roi-map?name=Dana',
  slide: { line: 'We know where the return is stuck: governance.', move: 'AI Councils. Because approvals wait months.', rows: [{ held: 'Your rollout', barrier: 'Governance', change: 'AI Councils', fix: 'A council that meets twice a month.' }] } };
test('the map PDF keeps only allowlisted links (Melissa\'s site and calendar)', () => {
  const r = P.parseMap(SAMPLE); assert.equal(r.ok, true);
  assert.deepEqual(r.map.programs.map(x => x.name), ['Governance Network Workshop'], 'a foreign link is dropped');
  assert.equal(r.map.rows[0].calledUrl, 'https://hyperadaptive.solutions/programs/governance-network');
  assert.equal(P.parseMap({ ...SAMPLE, book: 'https://evil.test' }).map.book, '');
  assert.equal(P.parseMap({}).ok, false);
});
test('the map PDF renders: a real PDF, two pages or more, with the links', async () => {
  const buf = await P.renderMapPdf(P.parseMap(SAMPLE).map);
  assert.equal(buf.slice(0, 5).toString(), '%PDF-');
  const raw = buf.toString('latin1');
  assert.ok((raw.match(/\/Type \/Page\b/g) || []).length >= 2, 'map page plus the offerings page');
  assert.ok(raw.includes('hyperadaptive.solutions/programs/governance-network'), 'the offering link is in the PDF');
  assert.ok(raw.includes('cal.com/melissa.m.reeve/roi-map'), 'the booking link is in the PDF');
});

test('the board-ready slide (Dec 8) is page 1: a 16:9 page with the board line, the rows and their first move', async () => {
  const buf = await P.renderMapPdf(P.parseMap(SAMPLE).map);
  const raw = buf.toString('latin1');
  assert.match(raw, /\/MediaBox \[0 0 960 540\]/, 'a 16:9 slide page'); assert.match(raw, /\/MediaBox \[0 0 612 792\]/, 'then Letter map pages');
  assert.ok(raw.indexOf('[0 0 960 540]') < raw.indexOf('[0 0 612 792]'), 'the slide comes first');
  const none = (await P.renderMapPdf(P.parseMap({ ...SAMPLE, slide: null }).map)).toString('latin1');
  assert.doesNotMatch(none, /960 540/, 'no board line, no slide');
});
