// 45-day re-run (Melissa, Dec 8): 45 days after someone finishes, one free code by email; their new map shows next to the first.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path'); const fs = require('node:fs');
const ROOT = path.join(__dirname, '..', '..'), DAY = 864e5;
let C, M, R, E, base = process.env.BASE_URL, srv;
test.before(async () => {
  C = await import('../../src/server/invites/core.mjs'); M = await import('../../src/server/invites/memory-store.mjs');
  R = await import('../../src/server/rerun/core.mjs'); E = await import('../../src/server/emails/core.mjs');
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3115'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3115';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(() => { if (srv) process.kill(-srv.pid); });

function fakeLeads(rows) {
  return {
    rows,
    async dueForRerun(cutoff, limit) { return rows.filter(r => r.created_at <= cutoff && !r.rerun_sent_at && !r.rerun_of).slice(0, limit); },
    async markRerun(id, code, at) { const r = rows.find(x => x.id === id); r.rerun_code = code; r.rerun_sent_at = at; },
    async latestFor(email) { return [...rows].filter(r => r.email === email).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] || null; },
  };
}
const lead = (id, daysAgo, now, more = {}) => ({ id, email: id + '@acme.co', first_name: 'Dana', first_move: 'Name an owner.', created_at: new Date(now - daysAgo * DAY).toISOString(), rerun_sent_at: null, rerun_of: null, ...more });

test('X1 the job emails a free re-run code at 45 days, not before, once, and skips anyone who already ran again', async () => {
  const now = Date.parse('2027-02-20T16:00:00Z'), s = M.memoryStore(), sent = [];
  const L = fakeLeads([lead('due', 45, now), lead('early', 44, now), lead('old', 50, now), lead('test', 60, now, { email: 'x@example.com' }), lead('aga', 70, now, { email: 'z@acme.co' }), lead('agb', 2, now, { email: 'z@acme.co' }), lead('re', 80, now, { rerun_of: 'due' })]);
  const out = await R.runRerun({ leads: L, invites: s, send: async m => { sent.push(m); return { id: 'e' + sent.length }; }, origin: 'https://map.x', now });
  assert.deepEqual(out, { sent: 2, skipped: 2, failed: 0 });
  assert.deepEqual(sent.map(m => m.to[0]).sort(), ['due@acme.co', 'old@acme.co']);
  const row = L.rows.find(r => r.id === 'due'), inv = s._dump().invites.get(row.rerun_code);
  assert.equal(inv.pay_exempt, true, 'free'); assert.equal(inv.rerun_of, 'due', 'tied to the first run'); assert.equal(inv.owner, null);
  assert.ok(sent[0].text.includes('https://map.x/?invite='), 'the link');
  assert.equal(L.rows.find(r => r.id === 'early').rerun_sent_at, null, '44 days: not yet');
  assert.equal((await R.runRerun({ leads: L, invites: s, send: async () => ({ id: 'x' }), origin: 'https://map.x', now })).sent, 0, 'never twice');
});
test('X2 a failed send is retried the next day', async () => {
  const now = Date.now(), L = fakeLeads([lead('a', 46, now)]), s = M.memoryStore();
  assert.equal((await R.runRerun({ leads: L, invites: s, send: async () => ({ error: '500' }), origin: 'https://map.x', now })).failed, 1);
  assert.equal(L.rows[0].rerun_sent_at, null);
  assert.equal((await R.runRerun({ leads: L, invites: s, send: async () => ({ id: 'ok' }), origin: 'https://map.x', now: now + DAY })).sent, 1);
});
test('X3 a re-run code starts free, says which run it re-runs, and issues no new invites at the map', async () => {
  const s = M.memoryStore(); const c = await C.issueRerunCode(s, 'lead-1');
  const st = await C.startRun(s, c.code, Date.now(), { payments: true }); assert.equal(st.ok, true); assert.equal(st.rerunOf, 'lead-1');
  const done = await C.completeRun(s, { runId: st.runId, code: c.code, firstName: 'Dana', email: 'dana@acme.co' }, Date.now(), undefined, { payments: true });
  assert.equal(done.ok, true); assert.deepEqual(done.codes, []);
});
test('X4 the re-run email is Melissa\'s copy', () => {
  const m = E.rerunEmail({ email: 'dana@acme.co', first_name: 'Dana', first_move: 'Name an owner.', link: 'https://map.x/?invite=ACDEFG' });
  assert.equal(m.subject, 'Dana, did the barrier move?');
  assert.match(m.text, /^Hi Dana,\n\n45 days ago you ran Finding the ROI in AI and said you'd start with “Name an owner\.”\n\nRun it again\. It takes 15 minutes, and you'll see your new map next to your first one, so you can tell whether the barrier moved\.\n\nRun it again: https:\/\/map\.x\/\?invite=ACDEFG\n\nNo charge\. It came with your first run\. Your link works once, for 14 days\.\n\nMelissa$/);
  assert.doesNotMatch(m.text + m.html, /—|headwind/i);
});
test('X5 then and now: moved, still stuck, and new', () => {
  assert.deepEqual(R.compareRuns(['governance', 'literacy'], ['literacy', 'process']), { moved: ['governance'], stuck: ['literacy'], fresh: ['process'] });
});
test('X6 the cron route refuses without the secret; vercel.json runs it daily at 9 AM Mountain', async () => {
  const H = process.env.BYPASS ? { 'x-vercel-protection-bypass': process.env.BYPASS } : {};
  assert.equal((await fetch(base + '/api/health', { headers: H })).status, 200, 'positive control');
  assert.equal((await fetch(base + '/api/cron/rerun', { headers: H })).status, 401);
  assert.equal((await fetch(base + '/api/cron/rerun', { headers: { ...H, authorization: 'Bearer guess' } })).status, 401);
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.deepEqual(v.crons, [{ path: '/api/cron/rerun', schedule: '0 16 * * *' }]);
});
test('X7 the re-run map shows both runs side by side (wired from the start reply)', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'roi', 'engine.js'), 'utf8');
  assert.match(js, /RERUN = r\.rerun && Array\.isArray\(r\.rerun\.barriers\)/); assert.match(js, /RERUN \? rerunPanel\(\) : null/);
  assert.match(js, /"Did the barrier move\?"/); assert.match(js, /el\("th", \{ text: "Today" \}\)/);
});
