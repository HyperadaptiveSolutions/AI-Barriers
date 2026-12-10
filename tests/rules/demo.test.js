// Melissa's demo link (Dec 10): one link she can show again and again. Reusable, never expires, works in
// production, skips the $75, issues no invites, never counts toward the first 25, and its runs stay out of
// the anonymized analysis and the 45-day re-run. The map email still goes, so she can demo it too.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..'), DAY = 864e5, T0 = Date.parse('2027-01-10T15:00:00Z');
let C, M;
test.before(async () => { C = await import('../../src/server/invites/core.mjs'); M = await import('../../src/server/invites/memory-store.mjs'); });
const demoCode = async (s, now = T0) => { const r = await C.issueCodes(s, 1, now, undefined, 'Demo', null, { demo: true, first25: true, payExempt: true }); assert.equal(r.ok, true); return r.codes[0]; };
const PROD = { payments: true }; // production: dev codes off, payments on

test('D1 a demo link works run after run, in production, long after a code would expire, and is never spent', async () => {
  const s = M.memoryStore(), code = await demoCode(s);
  for (let i = 0; i < 4; i++) {
    const at = T0 + i * 60 * DAY;
    const r = await C.startRun(s, code.toLowerCase(), at, PROD); assert.equal(r.ok, true, 'start ' + i); assert.equal(r.demo, true);
    const f = await C.completeRun(s, { runId: r.runId, code, firstName: 'Melissa', email: 'm@acme.co' }, at, undefined, PROD);
    assert.equal(f.ok, true, 'finish ' + i);
  }
  assert.equal((await s.getInvite(code)).spent_at, null);
});

test('D2 a demo link never asks for the $75', async () => {
  const s = M.memoryStore(), code = await demoCode(s), plain = (await C.issueCodes(s, 1, T0)).codes[0];
  assert.equal((await C.startRun(s, plain, T0, PROD)).reason, 'payment_required', 'positive control: an ordinary code pays');
  assert.equal(await C.needsPayment(s, await s.getInvite(code), PROD), false);
});

test('D3 a demo run issues no invites, and the demo code never counts toward the first 25', async () => {
  const s = M.memoryStore(), before = await C.invitesLeft(s), code = await demoCode(s);
  assert.equal(await C.invitesLeft(s), before, 'first 25 unchanged even with the tick on');
  assert.equal((await s.getInvite(code)).first25, undefined);
  const r = await C.startRun(s, code, T0, PROD);
  const f = await C.completeRun(s, { runId: r.runId, code, firstName: 'Melissa', email: 'm@acme.co' }, T0, undefined, PROD);
  assert.deepEqual(f.codes, []);
  assert.equal([...s._dump().invites.values()].length, 1, 'no new codes in the store');
});

test('D4 a retired demo link stops working and shows as used; only demo codes can be retired', async () => {
  const s = M.memoryStore(), code = await demoCode(s), plain = (await C.issueCodes(s, 1, T0)).codes[0];
  assert.deepEqual(await C.retireDemo(s, plain, T0), { ok: false, reason: 'unknown' });
  assert.deepEqual(await C.retireDemo(s, code, T0), { ok: true });
  assert.deepEqual(await C.startRun(s, code, T0 + DAY, PROD), { ok: false, reason: 'spent' });
});

test('D5 an ordinary code is unchanged: spent after one run, two new invites', async () => {
  const s = M.memoryStore(), code = (await C.issueCodes(s, 1, T0, undefined, null, null, { payExempt: true })).codes[0];
  const r = await C.startRun(s, code, T0, PROD); assert.equal(r.demo, false);
  const f = await C.completeRun(s, { runId: r.runId, code, firstName: 'Dana', email: 'd@acme.co' }, T0, undefined, PROD);
  assert.equal(f.codes.length, 2);
  assert.deepEqual(await C.startRun(s, code, T0, PROD), { ok: false, reason: 'spent' });
});

// The wiring that keeps demo runs out of the data. Source checks, because these live in route handlers and the Supabase store.
const src = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
test('D6 demo runs are marked on the lead and kept out of the re-run, the admin lead list and the SQL spend', () => {
  assert.match(src('src/app/api/lead/route.ts'), /inv\?\.demo \? \{ demo: true \}/, 'lead row marked demo');
  const L = src('src/server/leads/store.ts');
  assert.match(L, /dueForRerun[\s\S]*?\.eq\("demo", false\)/, 'no 45-day re-run for a demo run');
  assert.match(L, /latestFor[\s\S]*?\.eq\("demo", false\)/, "a demo run never stands in for someone's real run");
  assert.match(src('src/app/admin/AdminPanel.tsx'), /const testLead = \(l: Lead\) => !!l\.demo/, 'hidden with test data');
  const sql = src('supabase/migrations/20261210000001_demo.sql');
  assert.match(sql, /coalesce\(is_dev, false\) = false and coalesce\(is_demo, false\) = false/, 'complete_run does not spend a demo code');
});

test('D7 the demo run shows no invite box on the email screen (no invites to give)', () => {
  const e = src('public/roi/engine.js');
  assert.match(e, /DEMO = r\.demo === true/);
  assert.match(e, /DEMO \? null : el\("label", \{ class: "invbox"/);
});
