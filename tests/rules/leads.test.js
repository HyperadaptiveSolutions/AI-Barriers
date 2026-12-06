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
  assert.match(m.from, /^Melissa M\. Reeve <map@notification\.hyperadaptive\.solutions>$/);
  const link = new URL(m.text.match(/https:\/\/cal\.com\/\S+/)[0]);
  assert.equal(link.origin + link.pathname, core.BOOK_URL); assert.equal(link.searchParams.get('email'), 'dana@acme.co'); assert.equal(link.searchParams.get('name'), 'Dana Ruiz');
  assert.doesNotMatch(m.text + m.html, /—|headwinds/i);
});
test("the email is Melissa's copy, with her blanks filled", () => {
  const m = core.mapEmail(core.normalizeLead(good).lead, { invites: ['https://x.test/?invite=ACDEFG', 'https://x.test/?invite=HJKLMN'] });
  assert.equal(m.subject, 'Dana, your map: where your AI return is stuck');
  assert.match(m.text, /^Hi Dana,\n\nHere's your map, as promised\.\n\nYour return got held up in 2 places: governance and literacy\. You said you'd start with “Name an owner\.”\n\nShare it with your leadership team\. They'll have their own read on which barrier is the biggest\.\n\nWant to pressure-test that first move\? Grab 30 minutes with me\. Bring the map\.\n\nBook 30 minutes with Melissa: https:\/\/cal\.com\/\S+\n\nP\.S\. This is invite-only for now\. You get two invites, good for 14 days:\nhttps:\/\/x\.test\/\?invite=ACDEFG\nhttps:\/\/x\.test\/\?invite=HJKLMN\n\nMelissa\n/);
  assert.match(m.html, />Book 30 minutes with Melissa</);
});
test('a sentence with an empty blank is left out, and one barrier reads "1 place"', () => {
  const one = core.mapEmail(core.normalizeLead({ ...good, barriers: ['process'], firstMove: '' }).lead);
  assert.match(one.text, /held up in 1 place: process reinvention\.\n/); assert.doesNotMatch(one.text, /You said you'd start/); assert.doesNotMatch(one.text, /P\.S\./);
  const none = core.mapEmail(core.normalizeLead({ ...good, barriers: [] }).lead);
  assert.doesNotMatch(none.text, /held up in/); assert.match(none.text, /You said you'd start with/, 'positive control: the first move stays');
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

// H15 (R5 addition, Dec 6): the lead row carries source_partner, and the map email never shows it.
test('H15 the map email shows no partner slug, even when the lead row carries one', () => {
  const lead = { ...core.normalizeLead(good).lead, source_partner: 'acme-advisors' };
  const m = core.mapEmail(lead, { invites: ['https://x.test/?invite=ACDEFG'] });
  assert.ok(m.text.includes('Dana') && m.html.includes('Dana'), 'positive control: the email has the name');
  for (const t of [m.text, m.html, m.subject]) assert.doesNotMatch(t, /acme-advisors/i);
});
test('the lead route stores the run\'s partner on the lead row (H11)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app', 'api', 'lead', 'route.ts'), 'utf8');
  assert.match(src, /partnerOf\(/); assert.match(src, /source_partner/);
});
