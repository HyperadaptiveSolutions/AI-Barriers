// Acceptance suite for "Finding the ROI in AI".
// Run: node --test roi.acceptance.test.js
// Target: ROI_PAGE=<path to built page fragment> (default reference/prototype-v13.html) or ROI_URL=<live url>.
// The suite reads visible text and a small test hook (window.__roi.G()) that the live build must keep.
const test = require('node:test'); const assert = require('node:assert/strict');
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const os = require('os');

const SRC = process.env.ROI_PAGE || path.join(__dirname, '..', '..', 'reference', 'prototype-v13.html');
let browser, pageUrl;
test.before(async () => {
  browser = await chromium.launch();
  if (process.env.ROI_URL) { pageUrl = process.env.ROI_URL; return; }
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'roi-')), 'page.html');
  fs.writeFileSync(f, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' + fs.readFileSync(SRC, 'utf8') + '</body></html>');
  pageUrl = 'file://' + f;
});
test.after(async () => { await browser.close(); });

// Walk one full run. level: 1 executive, 2 one level down. have: answers on the four structure screens.
async function walk({ level = 1, mode = 'chip', width = 1280, have = ['no', 'no', 'no', 'no'], voice = false } = {}) {
  const p = await browser.newPage({ viewport: { width, height: 860 } });
  const errors = []; p.on('pageerror', e => errors.push(String(e)));
  if (voice) await p.addInitScript(() => {
    window.__spoken = [];
    const tts = { speak: t => { window.__spoken.push(String(t)); return Promise.resolve(); }, stop: () => Promise.resolve(), onState: () => {} };
    window.claude = { use: n => Promise.resolve(n === 'tts' ? tts : null) };
  });
  await p.goto(pageUrl); await p.waitForTimeout(500);
  const vis = async s => (await p.locator(s).count()) > 0 && await p.locator(s).first().isVisible();
  const screens = []; let tagged = 0, picks = 0, typed = 0, sx = 0, reached = false, idle = 0;
  // Phase 2: the sorter is a network call, so a screen can show no controls while it waits.
  // Waiting does not count as a step; give up only after 30 s with nothing to press.
  for (let i = 0; i < 90; i++) {
    await p.waitForTimeout(250);
    const snap = await p.evaluate(() => ({ text: document.querySelector('main').innerText, days: +document.querySelector('#days').innerText,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sxCols: (() => { const e = document.querySelector('.sx'); return e ? getComputedStyle(e).gridTemplateColumns.split(' ').length : 0; })(),
      cards: document.querySelectorAll('#line:not([hidden]) .stn').length, model: !!document.querySelector('.model img') }));
    screens.push(snap);
    if (await vis('.map')) { reached = true; break; }
    if (await vis('.fld input')) { for (const el of await p.locator('.fld input').all()) await el.fill((await el.getAttribute('type')) === 'email' ? 'dana@example.com' : 'Dana'); await p.click('#controls .btn.primary'); }
    else if (await vis('.sx')) { const k = { yes: 0, part: 1, no: 2 }[have[sx++] || 'no']; await p.locator('#controls .acts .btn').nth(k).click(); }
    else if (await vis('#field')) { typed++;
      if (mode === 'type' && typed % 2 === 1) { await p.fill('#field', typed === 1 ? 'We gave everyone a license and ran lunch and learns' : 'Use AI to draft it from last year'); await p.press('#field', 'Enter'); }
      else if (await vis('#controls > .btn.chk')) { await p.locator('#controls > .btn.chk').nth(typed % 3).click(); await p.click('#controls > .btn.primary'); }
      else await p.locator('#controls > .btn').nth(0).click(); }
    else if (await vis('.pk')) { await p.locator('.pk').nth(picks === 0 ? level - 1 : 2).click(); picks++; }
    else if (await vis('.stn.can')) { for (const s of ['#st0', '#st1', '#st4']) await p.click(s); await p.click('#controls .btn.primary'); }
    else if (await vis('#controls.card > .btn')) {
      if (await vis('#controls.card > .btn.primary')) { if (tagged < 2) { await p.locator('#controls.card > .btn:not(.primary)').nth(tagged + 1).click(); tagged++; } else { tagged = 0; await p.click('#controls .btn.primary'); } }
      else await p.locator('#controls.card > .btn').first().click(); }
    else if (await vis('#controls .btn.primary')) await p.click('#controls .btn.primary');
    else if (await vis('#controls .btn')) await p.locator('#controls .btn').last().click();
    else if (++idle <= 120) { i--; screens.pop(); continue; }
    else break;
    idle = 0;
  }
  const G = await p.evaluate(() => JSON.parse(JSON.stringify(window.__roi.G())));
  const spoken = voice ? await p.evaluate(() => window.__spoken) : [];
  const map = reached ? await p.locator('.map').innerText() : '';
  await p.close();
  return { screens, G, spoken, map, reached, errors, all: screens.map(s => s.text).join('\n') };
}
const cache = {}; const run = (k, o) => (cache[k] = cache[k] || walk(o));
const exec = () => run('exec', { level: 1, voice: true });
const proc = () => run('proc', { level: 2 });
const ORDER = ['AI Councils', 'AI Leads', 'AI Activation Hubs', 'AI Knowledge Engine'];
const CLEARS = { governance: 'AI Councils', literacy: 'AI Leads', connectivity: 'AI Activation Hubs', coordination: 'AI Knowledge Engine' };
const KEYS = ['governance', 'literacy', 'connectivity', 'coordination'];

test('A1 every path reaches the map with no page errors', async () => {
  for (const r of [await exec(), await proc(), await run('type', { level: 1, mode: 'type' })]) { assert.ok(r.reached, 'map not reached'); assert.deepEqual(r.errors, []); }
});
test('A2 the opening screen has a Start button and the book, and lists no barriers', async () => {
  const t = (await exec()).screens[0].text;
  assert.match(t, /Start/); assert.match(t, /Melissa M\. Reeve/); assert.doesNotMatch(t, /Connectivity|Governance/);
});
test('A3 the word is "barriers" everywhere', async () => {
  for (const r of [await exec(), await proc()]) assert.doesNotMatch(r.all + r.map, /headwind/i);
});
test('A4 executive level: the barriers never come as one', async () => {
  const hit = new Set((await exec()).G.stalls.map(s => s.hw)); assert.ok(hit.size >= 2, 'expected at least two barriers, got ' + [...hit]);
});
test('A5 the countdown only moves forward', async () => {
  for (const r of [await exec(), await proc()]) r.screens.reduce((a, s) => { assert.ok(s.days <= a, `days went ${a} -> ${s.days}`); return s.days; }, 90);
});
test('B1 the PC story is told as one story, then "And now", then "What\'s missing"', async () => {
  const s = (await exec()).screens.map(x => x.text);
  const a = s.findIndex(t => /In the 1990s, we put a PC on everybody's desk/.test(t) && /We spun up IT help desks/.test(t) && /We funded entire IT departments/.test(t));
  const b = s.findIndex(t => /most organizations don't have named support systems in place/.test(t));
  const c = s.findIndex(t => /AI doesn't install itself/.test(t) && /smooths out the barriers to going AI-native/.test(t));
  assert.ok(a > 0 && b === a + 1 && c === b + 1, `story order wrong: ${a}, ${b}, ${c}`);
});
test('B2 the Hyperadaptive Model graphic appears with its CC BY credit', async () => {
  const s = (await exec()).screens.find(x => x.model); assert.ok(s, 'no model screen'); assert.match(s.text, /One system for installing AI/i); assert.match(s.text, /CC BY 4\.0/);
});
test('B3 four support structures, one screen each, in model order, each compared with today', async () => {
  const s = (await exec()).screens.filter(x => /Support structure \d of 4/i.test(x.text));
  assert.equal(s.length, 4);
  s.forEach((x, i) => { assert.match(x.text, new RegExp('Support structure ' + (i + 1) + ' of 4', 'i')); assert.ok(x.text.includes(ORDER[i])); assert.match(x.text, /What most companies have now/i); assert.match(x.text, /With this in place/i); assert.match(x.text, /Where is your company on this today\?/); });
  assert.match(s[0].text, /Static governance/); assert.match(s[0].text, /Dynamic governance/); assert.match(s[1].text, /influence without authority/);
});
test('B4 the board story links each barrier hit to what changes, then asks for a first move', async () => {
  const r = await exec(), i = r.screens.findIndex(x => /Here's the story you can tell the board/.test(x.text)); assert.ok(i > 0);
  const t = r.screens[i].text; assert.match(t, /What got held up/i); assert.match(t, /What got in the way/i); assert.match(t, /What changes/i); assert.match(t, /simple but not easy/);
  assert.match(r.screens[i + 1].text, /Which structure do you stand up first/);
});
test('B5 the map question reads "Who should we send your map to?"', async () => { assert.match((await exec()).all, /Who should we send your map to\?/); });
test('C1 one level down: the workflow shows as five step cards, and a held idea reads gently', async () => {
  const r = await proc(); assert.ok(r.screens.some(s => /Here's how it runs today/.test(s.text) && s.cards === 5));
  const v = r.screens.find(s => /This one hit a snag\./.test(s.text)); assert.ok(v, 'no verdict screen'); assert.match(v.text, /What got in the way/i); assert.doesNotMatch(r.all, /Your idea is blocked/);
});
test('D1 map: where to start is the first structure, in model order, that clears a barrier they hit and they don\'t have', async () => {
  const r = await exec(), hit = KEYS.filter(k => r.G.stalls.some(s => s.hw === k)); assert.ok(hit.length);
  assert.ok(r.map.includes('Start with ' + CLEARS[hit[0]]), 'expected start: ' + CLEARS[hit[0]]);
  const r2 = await walk({ level: 1, have: KEYS.map(k => (k === hit[0] ? 'yes' : 'no')) });
  if (hit[1]) assert.ok(r2.map.includes('Start with ' + CLEARS[hit[1]]), 'expected start to move to ' + CLEARS[hit[1]]);
});
test('D2 map: carries the board line, the support system row, the CC BY credit, and no client names', async () => {
  const m = (await exec()).map; assert.match(m, /What you can tell the board/i); assert.match(m, /Your support system today/i); assert.match(m, /CC BY 4\.0/);
  assert.doesNotMatch(m, /Greenfield|GE Appliances|Keypath/); assert.doesNotMatch(m, /—/);
});
test('D3 a typed answer lands on the map', async () => {
  const r = await run('type', { level: 1, mode: 'type' }); assert.ok(r.G.stalls.some(s => s.hw === 'literacy'), 'license + lunch-and-learns should map to literacy');
});
test('E1 voice reads the whole screen, in conversation', async () => {
  const sp = (await exec()).spoken; assert.ok(sp.length > 10, 'voice did not speak');
  const has = re => assert.ok(sp.some(t => re.test(t)), 'never spoken: ' + re);
  has(/In the 1990s, we put a PC on everybody's desk\. And when we rolled out/); has(/Who should we send your map to\? Your name and company/);
  has(/Here's what changes\./); has(/simple but not easy/); assert.ok(!sp.some(t => /—/.test(t)));
});
test('F1 no sideways scroll on a phone, and the 850px panel gets the desktop layout', async () => {
  const ph = await run('phone', { level: 1, width: 400 }); ph.screens.forEach((s, i) => assert.ok(s.overflow <= 1, `screen ${i} overflows by ${s.overflow}px at 400px`));
  const pn = await run('panel', { level: 2, width: 850 }); pn.screens.forEach((s, i) => assert.ok(s.overflow <= 1, `screen ${i} overflows at 850px`));
  assert.ok(pn.screens.filter(s => s.sxCols).every(s => s.sxCols === 2), 'structure screens should be two columns at 850px');
});

// ---- Red: written before the build. Marked todo so the suite stays readable until the live build exists.
// Once the gate exists, every walk above opens with ?invite=<ROI_INVITE>.
const open = async (q = '') => { const p = await browser.newPage({ viewport: { width: 1280, height: 860 } }); await p.goto(pageUrl + q); await p.waitForTimeout(500); return p; };
test('H1 no invite code: a waitlist screen, and no way to start', { todo: 'invite gate not built' }, async () => {
  const p = await open(); const t = await p.locator('main').innerText(); await p.close();
  assert.match(t, /invite/i); assert.doesNotMatch(t, /^Start/m);
});
test('H2 a code is spent after one completed run', { todo: 'needs the live lead store' }, () => { assert.fail('write against the invite API: POST /api/invite/redeem twice, second call is refused'); });
test('H3 finishing the map issues exactly two new invite codes, tied to the person who finished', { todo: 'needs the live lead store' }, () => { assert.fail('write against the invite API: GET /api/invites?owner=<lead> returns two unspent codes'); });
test('H4 the map offers the two invites with links to copy', { todo: 'invite panel not built' }, async () => {
  const r = await exec(); assert.match(r.map, /invite two people/i); assert.equal((r.map.match(/\?invite=/g) || []).length, 2);
});
test('H5 the share card carries none of their answers', { todo: 'share card not built' }, async () => {
  const r = await run('type', { level: 1, mode: 'type' }); const card = (r.map.split(/Share this/i)[1] || ''); assert.ok(card.length > 0, 'no share card'); assert.doesNotMatch(card, /lunch and learns|Dana/);
});
test('H6 every run records who invited whom', { todo: 'needs the live lead store' }, () => { assert.fail('write against the invite API: each lead row carries invited_by'); });
test('H7 an invite expires 14 days after it is issued', { todo: 'needs the live lead store' }, () => { assert.fail('write against the invite API: a code issued 15 days ago is refused and the waitlist screen shows'); });
test('H8 the invitee sees who invited them, only with the inviter\'s yes', { todo: 'invite panel not built' }, () => { assert.fail('with consent: the opening screen reads "<first name> invited you". Without: no name anywhere on the page'); });
