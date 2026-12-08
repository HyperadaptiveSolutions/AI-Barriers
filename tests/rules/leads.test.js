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
// Rebuilt on Melissa's instruction (Dec 8): branded HTML, the map attached as a PDF, a 30-minute debrief with her and Liza,
// and a P.S. that names the codes' real last day (first-group codes run to January 9, not "14 days").
test("the email is Melissa's copy, with her blanks filled", () => {
  const m = core.mapEmail(core.normalizeLead(good).lead, { pdf: true, invites: [{ url: 'https://x.test/?invite=ACDEFG', expires_at: '2027-01-10T07:00:00.000Z' }, { url: 'https://x.test/?invite=HJKLMN', expires_at: '2027-01-10T07:00:00.000Z' }] });
  assert.equal(m.subject, 'Dana, your map: where your AI return is stuck');
  assert.match(m.text, /^Hi Dana,\n\nHere's your map, as promised\. It's attached as a PDF\.\n\nWhere your return is stuck\. Your return got held up in 2 places: governance and literacy\. You said you'd start with “Name an owner\.”\n\nYour 30-minute debrief\. Liza Ridgway and I will go through your map with you, finish your board slide in your words and pressure-test your first move\. Book any time through January 23\.\n\nBook your 30-minute debrief: https:\/\/cal\.com\/\S+\n\nShare it\. Share it with your leadership team\. They'll have their own read on which barrier is the biggest\.\n\nIn 45 days\. I'll send you a link to run it again, so you can see whether the barrier moved\.\n\nMelissa\n\nP\.S\. This is invite-only for now\. You get two invites, good through January 9:\nhttps:\/\/x\.test\/\?invite=ACDEFG\nhttps:\/\/x\.test\/\?invite=HJKLMN\n\n----------\n\n/);
  assert.match(m.html, />Book your 30-minute debrief</);
  assert.doesNotMatch(m.text + m.html, /14 days|Book 30 minutes|Grab 30 minutes/);
});
test('the map email is branded and phone-safe: logo, Aileron with a fallback, one 600px column, a big button', () => {
  const { html } = core.mapEmail(core.normalizeLead(good).lead);
  assert.match(html, /<img src="https:\/\/map\.hyperadaptive\.solutions\/img\/logo\.png"/); assert.match(html, /font-family:Aileron/); assert.match(html, /Aileron,Arial/);
  assert.match(html, /max-width:600px/); assert.match(html, /name="viewport"/); assert.match(html, /padding:14px 24px/);
  assert.doesNotMatch(html, /P\.S\./, 'no invites, no P.S.'); assert.match(core.mapEmail(core.normalizeLead(good).lead).text, /Here's your map, as promised\.\n/, 'no PDF: no "attached" line');
});
test('the lead route attaches the PDF and passes each invite\'s expiry', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app', 'api', 'lead', 'route.ts'), 'utf8');
  assert.match(src, /filename: "roi-map\.pdf"/); assert.match(src, /renderMapPdf\(pm\.map\)/); assert.match(src, /expires_at: i\.expires_at/);
});
test('the end of the run hands off with one "Book your 30-minute debrief" button; no team pitch above it', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public', 'roi', 'engine.js'), 'utf8');
  assert.equal((js.match(/class: "btn primary book"/g) || []).length, 1);
  assert.match(js, /text: "Book your 30-minute debrief"/); assert.match(js, /el\("h3", \{ text: "Your 30-minute debrief" \}\)/);
  assert.doesNotMatch(js, /Go deeper in 40 minutes|Book 30 minutes with Melissa/);
  const map = js.slice(js.indexOf('function showMap0'), js.indexOf('window.__roi ='));
  assert.ok(map.indexOf('id: "debrief"') < map.indexOf('sharePanel()') && map.indexOf('sharePanel()') < map.indexOf('programsPanel()'), 'debrief, then share, then programs');
  assert.equal((map.match(/class: "btn primary/g) || []).length, 1, 'the debrief is the only primary button on the map');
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
