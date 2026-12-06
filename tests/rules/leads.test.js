// Phase 4: the lead store and the map email, as pure logic (the live checks are I1 to I3).
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
let core; test.before(async () => { core = await import(path.join(ROOT, 'src', 'server', 'leads', 'core.mjs')); });
const good = { first: 'Dana', last: 'Ruiz', org: 'Acme', email: 'dana@acme.co', barriers: ['governance', 'literacy'], startWith: 'AI Councils', firstMove: 'Name an owner', mapText: 'Your map: finding the ROI in AI\nDana Ruiz, Acme' };

test('a well-formed lead passes, with every field kept', () => {
  const r = core.normalizeLead(good); assert.equal(r.ok, true);
  assert.deepEqual(r.lead, { first_name: 'Dana', last_name: 'Ruiz', org: 'Acme', email: 'dana@acme.co', barriers: ['governance', 'literacy'], start_with: 'AI Councils', first_move: 'Name an owner', map_text: good.mapText });
});
test('a lead is refused for a bad email, an unknown barrier, an unknown structure, no name or no map', () => {
  for (const [k, v, reason] of [['email', 'not-an-email', 'email'], ['barriers', ['headwinds'], 'barriers'], ['startWith', 'AI Wizards', 'start_with'], ['first', '', 'first_name'], ['mapText', '', 'map'], ['org', 'x'.repeat(121), 'field']]) {
    const r = core.normalizeLead({ ...good, [k]: v }); assert.equal(r.ok, false, k); assert.equal(r.reason, reason, k);
  }
});
test('no mail goes to addresses that cannot receive it', () => {
  assert.equal(core.sendable('dana@acme.co'), true, 'positive control');
  assert.equal(core.sendable('delivered+x@resend.dev'), true, 'the test inbox is sendable');
  for (const e of ['dana@example.com', 'a@b.test', 'a@b.invalid', 'a@localhost']) assert.equal(core.sendable(e), false, e);
});
test('the map email carries the map exactly, and a prefilled booking link', () => {
  const lead = core.normalizeLead(good).lead; const m = core.mapEmail(lead);
  assert.ok(m.text.length > lead.map_text.length && m.text.includes(lead.map_text), 'map text verbatim');
  assert.equal(m.subject, 'Your map: finding the ROI in AI'); assert.match(m.from, /@notification\.hyperadaptive\.solutions>$/);
  const link = new URL(m.text.match(/https:\/\/cal\.com\/\S+/)[0]);
  assert.equal(link.origin + link.pathname, core.BOOK_URL); assert.equal(link.searchParams.get('email'), 'dana@acme.co'); assert.equal(link.searchParams.get('name'), 'Dana Ruiz');
  assert.doesNotMatch(m.text + m.html, /—|headwinds/i);
});
test('the html email escapes what the participant typed', () => {
  const lead = core.normalizeLead({ ...good, first: '<b>x</b>', mapText: 'a <script>alert(1)</script>' }).lead;
  const { html } = core.mapEmail(lead); assert.ok(html.includes('&lt;script&gt;'), 'positive control: the text is there'); assert.doesNotMatch(html, /<script>|<b>x<\/b>/);
});
test('the screen and the email book the same calendar, and the prototype notes are gone', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'roi', 'engine.js'), 'utf8');
  const m = js.match(/const BOOK_URL = "([^"]+)"/); assert.ok(m, 'BOOK_URL in the engine'); assert.equal(m[1], core.BOOK_URL);
  assert.match(js, /class: "btn primary book"/); assert.match(js, /postJSON\("\/api\/lead"/);
  assert.doesNotMatch(js, /Prototype: nothing/);
});
