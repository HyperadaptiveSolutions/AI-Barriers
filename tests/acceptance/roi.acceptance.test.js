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

// Live-build helpers (phase 3). The invite gate needs a fresh code for every walk.
const withQuery = (url, q) => { if (!q) return url; q = q.replace(/^\?/, ''); return url + (url.includes('?') ? '&' : '?') + q; };
const target = () => { const u = new URL(process.env.ROI_URL); const bypass = u.searchParams.get('x-vercel-protection-bypass'); return { origin: u.origin, headers: bypass ? { 'x-vercel-protection-bypass': bypass } : {} }; };
async function api(pathname, { body, admin = false, cookie } = {}) {
  const t = target(); const headers = { ...t.headers };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (admin) headers['x-admin-secret'] = process.env.ROI_ADMIN_SECRET || '';
  if (cookie) headers.cookie = cookie;
  const res = await fetch(t.origin + pathname, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, cookie: set.map(c => c.split(';')[0]).join('; ') || cookie };
}
async function freshCode(issuedAt) {
  // payExempt (Dec 8): test codes skip the $75 so the walks run; P1 below checks that an ordinary code pays.
  const r = await api('/api/admin/invites', { admin: true, body: issuedAt ? { count: 1, note: 'ci', payExempt: true, issuedAt: new Date(issuedAt).toISOString() } : { count: 1, note: 'ci', payExempt: true } }); // 'ci' lets the admin panel hide test codes
  assert.equal(r.status, 200, 'admin issue failed: ' + JSON.stringify(r.json)); return r.json.codes[0];
}

// Walk one full run. level: 1 executive, 2 one level down. have: answers on the four structure screens.
async function walk({ level = 1, mode = 'chip', width = 1280, have = ['no', 'no', 'no', 'no'], voice = false, realEmail = false, code = null } = {}) {
  const p = await browser.newPage({ viewport: { width, height: 860 } });
  const errors = []; p.on('pageerror', e => errors.push(String(e)));
  if (voice) await p.addInitScript(() => {
    window.__spoken = [];
    const tts = { speak: t => { window.__spoken.push(String(t)); return Promise.resolve(); }, stop: () => Promise.resolve(), onState: () => {} };
    window.claude = { use: n => Promise.resolve(n === 'tts' ? tts : null) };
  });
  // Phase 5: the other walks collect lines without fetching audio, so CI spends no ElevenLabs characters
  // outside J1 and J2. (voice.js reads __voiceDry; the prototype page ignores it.)
  else await p.addInitScript(() => { window.__voiceDry = true; });
  await p.goto(process.env.ROI_URL ? withQuery(pageUrl, 'invite=' + (code || await freshCode())) : pageUrl); await p.waitForTimeout(500);
  const vis = async s => (await p.locator(s).count()) > 0 && await p.locator(s).first().isVisible();
  // Phase 4: one address per walk, so I1 finds this walk's lead. Only the I2 walk (realEmail) uses Resend's
  // test inbox; every other walk uses example.com, which the app never sends to (Dec 6: CI was sending ~12 emails a run).
  const tag = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const email = !process.env.ROI_URL ? 'dana@example.com' : realEmail ? 'delivered+roi' + tag + '@resend.dev' : 'dana+roi' + tag + '@example.com';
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
    // Dec 6: the first structure is a select box, then "Why ... first?" in their own words. The chip run decides with its team.
    if (await vis('#firstpick')) { if (mode === 'type') { await p.selectOption('#firstpick', { index: 1 }); await p.click('#controls .btn.primary'); } else await p.click('#controls .acts .lnk'); continue; }
    if (await vis('.fld input')) { for (const el of await p.locator('.fld input').all()) await el.fill((await el.getAttribute('type')) === 'email' ? email : 'Dana'); await p.click('#controls .btn.primary'); }
    else if (await vis('.sx')) { const k = { yes: 0, part: 1, no: 2 }[have[sx++] || 'no']; await p.locator('#controls .acts .btn').nth(k).click(); }
    else if (await vis('#field')) { typed++;
      // Phase 4: the typed run also types its first move, so I1 has one to check.
      if (mode === 'type' && /Which structure do you stand up first|Why .+ first\?/.test(snap.text)) { await p.fill('#field', 'Stand up an AI Council, owned by the COO'); await p.press('#field', 'Enter'); }
      else if (mode === 'type' && typed % 2 === 1) { await p.fill('#field', typed === 1 ? 'We gave everyone a license and ran lunch and learns' : 'Use AI to draft it from last year'); await p.press('#field', 'Enter'); }
      else if (await vis('#controls > .btn.chk')) { await p.locator('#controls > .btn.chk').nth(typed % 3).click(); await p.click('#controls > .btn.primary'); }
      else await p.locator('#controls > .btn').nth(0).click(); }
    else if (await vis('.pk')) { await p.locator('.pk').nth(picks === 0 ? level - 1 : 2).click(); picks++; }
    else if (await vis('.stn.can')) { for (const s of ['#st0', '#st1', '#st4']) await p.click(s); await p.click('#controls .btn.primary'); }
    else if (await vis('#controls.card > .btn')) {
      // Dec 10: the confirm card shows only the proposed barriers until "Something else in the way?" is pressed.
      if (await vis('#controls .addmore')) await p.click('#controls .addmore');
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
  const mapText = reached ? await p.evaluate(() => (window.__roi.mapText ? window.__roi.mapText() : '')) : '';
  const book = reached && (await p.locator('.map a.book').count()) ? await p.locator('.map a.book').first().getAttribute('href') : null;
  await p.close();
  return { screens, G, spoken, map, mapText, book, email, reached, errors, all: screens.map(s => s.text).join('\n') };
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
  has(/In the 1990s, we put a PC on everybody's desk\. And when we rolled out/); has(/Who should we send your map to\?/); // Melissa, Dec 6: the line about name and company is removed
  has(/Here's what changes\./); has(/simple but not easy/); assert.ok(!sp.some(t => /—/.test(t)));
});
test('F1 no sideways scroll on a phone, and the 850px panel gets the desktop layout', async () => {
  const ph = await run('phone', { level: 1, width: 400 }); ph.screens.forEach((s, i) => assert.ok(s.overflow <= 1, `screen ${i} overflows by ${s.overflow}px at 400px`));
  const pn = await run('panel', { level: 2, width: 850 }); pn.screens.forEach((s, i) => assert.ok(s.overflow <= 1, `screen ${i} overflows at 850px`));
  assert.ok(pn.screens.filter(s => s.sxCols).every(s => s.sxCols === 2), 'structure screens should be two columns at 850px');
});

// ---- Phase 3: invite gate. Every walk above opens with ?invite=<a fresh code from the admin route>.
const open = async (q = '') => { const p = await browser.newPage({ viewport: { width: 1280, height: 860 } }); await p.goto(withQuery(pageUrl, q)); await p.waitForTimeout(500); return p; };
// The waitlist screen: no way to start, and an email box to join the list.
const waitlistShown = async p => { const t = await p.locator('main').innerText(); return /invite/i.test(t) && !/^Start/m.test(t) && await p.locator('main input[type=email]').first().isVisible(); };
test('H1 no invite code: a waitlist screen, and no way to start', async () => {
  const p = await open(); const t = await p.locator('main').innerText(); const w = await waitlistShown(p); await p.close();
  assert.match(t, /invite/i); assert.doesNotMatch(t, /^Start/m); assert.ok(w, 'waitlist screen with an email box');
});
const live = process.env.ROI_URL ? false : 'needs a live build (ROI_URL) with ROI_ADMIN_SECRET';
const person = (name) => ({ firstName: name, email: name.toLowerCase() + '@example.com' });
// One full run through the API: start with the code, then reach the map. Returns the redeem reply.
async function apiRun(code, who = person('Dana')) {
  const s = await api('/api/invite/start', { body: { code } }); assert.equal(s.json.ok, true, 'start refused: ' + JSON.stringify(s.json));
  const r = await api('/api/invite/redeem', { body: who, cookie: s.cookie });
  // Dec 8: the two new codes are peer invites, which pay $75 when payments are on. Make them free so tests can start them.
  if (r.json.ok && Array.isArray(r.json.codes)) for (const c of r.json.codes) await api('/api/admin/pay-exempt', { admin: true, body: { code: c, exempt: true } });
  return r;
}
test('H2 a code is spent after one completed run', { skip: live }, async () => {
  const code = await freshCode();
  const s = await api('/api/invite/start', { body: { code } }); assert.equal(s.json.ok, true);
  const first = await api('/api/invite/redeem', { body: person('Dana'), cookie: s.cookie }); assert.equal(first.json.ok, true);
  const again = await api('/api/invite/redeem', { body: person('Dana'), cookie: s.cookie }); assert.equal(again.json.ok, false); assert.equal(again.json.reason, 'spent');
  const restart = await api('/api/invite/start', { body: { code } }); assert.equal(restart.json.ok, false); assert.equal(restart.json.reason, 'spent');
});
// Changed on Melissa's instruction (Dec 7): first-group codes last until January 9, so a code expires
// 14 days after issue or at the end of January 9, 2027 (Mountain time), whichever is later.
const expiryFor = (issued) => Math.max(Date.parse(issued) + 14 * 864e5, Date.parse('2027-01-10T07:00:00.000Z'));
test('H3 finishing the map issues exactly two new invite codes, tied to the person who finished', { skip: live }, async () => {
  const r = await apiRun(await freshCode()); assert.equal(r.json.ok, true); assert.equal(r.json.codes.length, 2);
  const owned = (await api('/api/admin/invites?owner=' + r.json.personId, { admin: true })).json.invites;
  assert.equal(owned.length, 2); assert.deepEqual(owned.map(i => i.code).sort(), [...r.json.codes].sort());
  for (const i of owned) { assert.equal(i.spent_at, null); assert.equal(Date.parse(i.expires_at), expiryFor(i.issued_at)); }
});
// H4 changed on Melissa's instruction (Dec 6): "remove the invite two people on the map". Invites go out from the email screen (K3).
test('H4 the map no longer shows the invite panel; invites go out from the email screen', async () => {
  const r = await exec(); assert.match(r.map, /Your map/, 'positive control: the map rendered');
  assert.doesNotMatch(r.map, /invite two people/i); assert.equal((r.map.match(/\?invite=/g) || []).length, 0);
});
test('H5 the share card carries none of their answers', async () => {
  const r = await run('type', { level: 1, mode: 'type' }); const card = (r.map.split(/Share this/i)[1] || ''); assert.ok(card.length > 0, 'no share card'); assert.doesNotMatch(card, /lunch and learns|Dana/);
});
test('H6 every run records who invited whom', { skip: live }, async () => {
  const a = await apiRun(await freshCode(), person('Avery')); assert.equal(a.json.ok, true);
  const b = await apiRun(a.json.codes[0], person('Blake')); assert.equal(b.json.ok, true);
  const pa = (await api('/api/admin/people/' + a.json.personId, { admin: true })).json.person;
  const pb = (await api('/api/admin/people/' + b.json.personId, { admin: true })).json.person;
  assert.equal(pa.first_name, 'Avery', 'positive control: the person row is readable');
  assert.equal(pa.invited_by, null); assert.equal(pb.invited_by, a.json.personId); assert.equal(pb.invite_code, a.json.codes[0]);
});
// Melissa, Dec 6 (decision card): H7 makes back-dated codes, which production refuses by design, so it runs on previews only.
// H7 changed on Melissa's instruction (Dec 7): first-group codes last until the end of January 9, 2027 (Mountain),
// so no code can expire on a live deploy before then. Until that date H7 checks the floor holds; after it, the 14 days.
test('H7 an invite expires 14 days after it is issued, and never before the end of January 9, 2027', { skip: live || (process.env.ROI_PRODUCTION === '1' ? 'back-dating is off in production; runs on every preview' : false) }, async () => {
  const fresh = await freshCode(Date.now() - 13 * 864e5); assert.equal((await api('/api/invite/start', { body: { code: fresh } })).json.ok, true, 'positive control: 13 days old still works');
  const old = await freshCode(Date.now() - 15 * 864e5);
  const r = await api('/api/invite/start', { body: { code: old } });
  if (Date.now() < Date.parse('2027-01-10T07:00:00.000Z')) {
    assert.equal(r.json.ok, true, '15 days old still works until the end of January 9');
    assert.equal(Date.parse((await inviteRow(old)).expires_at), Date.parse('2027-01-10T07:00:00.000Z'));
    return;
  }
  assert.equal(r.json.ok, false); assert.equal(r.json.reason, 'expired');
  const p = await browser.newPage({ viewport: { width: 1280, height: 860 } }); await p.goto(withQuery(pageUrl, 'invite=' + old)); await p.waitForTimeout(1500);
  const w = await waitlistShown(p); await p.close(); assert.ok(w, 'the screen shows the waitlist for an expired code');
});
test('H8 the invitee sees who invited them, only with the inviter\'s yes', { skip: live }, async () => {
  const a = await apiRun(await freshCode(), person('Marisol')); assert.equal(a.json.ok, true);
  const opening = async code => { const p = await browser.newPage({ viewport: { width: 1280, height: 860 } }); await p.goto(withQuery(pageUrl, 'invite=' + code)); await p.waitForTimeout(1500); const t = await p.locator('body').innerText(); await p.close(); return t; };
  const without = await opening(a.json.codes[0]);
  assert.match(without, /Start/, 'positive control: the opening screen rendered'); assert.doesNotMatch(without, /Marisol/i);
  assert.equal((await api('/api/invite/consent', { body: { show: true }, cookie: a.cookie })).json.ok, true);
  assert.match(await opening(a.json.codes[1]), /Marisol invited you/i); // the eyebrow is styled in capitals
});

// ---------- H9 to H16. Partner attribution (R5 addition, Melissa, Dec 6). Written before the code. ----------
// Each test makes its own throwaway partner (slug "ci-…"), wiped with the other test rows before the pilot.
const tagOf = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
async function newPartner() {
  const t = tagOf(), slug = 'ci-' + t, name = 'Ciq Partner ' + t;
  const r = await api('/api/admin/partners', { admin: true, body: { slug, name } });
  assert.equal(r.status, 200, 'admin add partner failed: ' + JSON.stringify(r.json)); return { slug, name, session: 'Ciq session ' + t };
}
const batch = (b, admin = true) => api('/api/admin/partner-batch', { admin, body: b });
const inviteRow = async code => { const r = await api('/api/admin/invites?code=' + code, { admin: true }); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json.invite; };
const ownedBy = async id => (await api('/api/admin/invites?owner=' + id, { admin: true })).json.invites;
// Reach the map on a code and store the lead (example.com: the app never sends to it).
async function apiLead(code, name) {
  const email = name.toLowerCase() + '+roi' + tagOf() + '@example.com';
  const r = await apiRun(code, { firstName: name, email }); assert.equal(r.json.ok, true, 'redeem: ' + JSON.stringify(r.json));
  const l = await api('/api/lead', { body: { first: name, email, barriers: ['governance'], startWith: 'AI Councils', firstMove: '', mapText: 'Your map' }, cookie: r.cookie });
  assert.equal(l.json.ok, true, 'lead: ' + JSON.stringify(l.json));
  return { ...r.json, cookie: r.cookie, lead: await leadFor(email) };
}
test('H9 batch issue creates exactly N unspent codes tagged with the partner and session label, at hop 0, expiring in 14 days', { skip: live }, async () => {
  const pt = await newPartner();
  const r = await batch({ partner: pt.slug, session: pt.session, count: 3 }); assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.codes.length, 3); assert.equal(new Set(r.json.codes).size, 3); assert.equal(r.json.links.length, 3);
  r.json.links.forEach((l, i) => assert.ok(l.endsWith('/?invite=' + r.json.codes[i]), l));
  for (const c of r.json.codes) {
    assert.match(c, /^[ACDEFGHJKLMNPQRTUVWXYZ234679]{6}$/);
    const i = await inviteRow(c); assert.ok(i, 'positive control: the code is stored');
    assert.equal(i.source_partner, pt.slug); assert.equal(i.partner_hop, 0); assert.equal(i.session_label, pt.session);
    assert.equal(i.spent_at, null); assert.equal(i.owner, null); assert.equal(Date.parse(i.expires_at), expiryFor(i.issued_at));
  }
});
test('H10 batch issue is refused without the admin credential, for an unknown partner, and for a count outside 1 to 12', { skip: live }, async () => {
  const pt = await newPartner(), ok = { partner: pt.slug, session: pt.session };
  assert.equal((await batch({ ...ok, count: 12 })).status, 200, 'positive control: 12 is allowed');
  assert.equal((await batch({ ...ok, count: 1 })).status, 200, 'positive control: 1 is allowed');
  assert.equal((await batch({ ...ok, count: 1 }, false)).status, 403, 'no admin credential');
  const unknown = await batch({ ...ok, partner: 'ci-nobody-' + tagOf(), count: 1 }); assert.equal(unknown.status, 400); assert.equal(unknown.json.reason, 'partner');
  for (const count of [0, 13, -1, 2.5, '3', null]) { const r = await batch({ ...ok, count }); assert.equal(r.status, 400, 'count ' + count); assert.equal(r.json.reason, 'count'); }
});
test('H11 a run started on a tagged code writes source_partner to the lead row', { skip: live }, async () => {
  const pt = await newPartner(); const [code] = (await batch({ partner: pt.slug, session: pt.session, count: 1 })).json.codes;
  const a = await apiLead(code, 'Harper'); assert.equal(a.lead.first_name, 'Harper', 'positive control: this run\'s lead');
  assert.equal(a.lead.source_partner, pt.slug);
});
test('H12 finishing on a hop-0 code issues two codes with the same partner at hop 1', { skip: live }, async () => {
  const pt = await newPartner(); const [code] = (await batch({ partner: pt.slug, session: pt.session, count: 1 })).json.codes;
  const a = await apiRun(code, person('Indra')); assert.equal(a.json.ok, true);
  const owned = await ownedBy(a.json.personId); assert.equal(owned.length, 2);
  for (const i of owned) { assert.equal(i.source_partner, pt.slug); assert.equal(i.partner_hop, 1); }
});
test('H13 finishing on a hop-1 code issues two ordinary codes, and that finisher\'s lead row still carries the partner', { skip: live }, async () => {
  const pt = await newPartner(); const [code] = (await batch({ partner: pt.slug, session: pt.session, count: 1 })).json.codes;
  const a = await apiRun(code, person('Jules')); assert.equal(a.json.ok, true);
  assert.equal((await inviteRow(a.json.codes[0])).partner_hop, 1, 'positive control: a hop-1 code');
  const b = await apiLead(a.json.codes[0], 'Kai');
  const owned = await ownedBy(b.personId); assert.equal(owned.length, 2);
  for (const i of owned) { assert.equal(i.source_partner, null); assert.equal(i.partner_hop, null); assert.equal(i.session_label, null); }
  assert.equal(b.lead.first_name, 'Kai', 'positive control: this run\'s lead'); assert.equal(b.lead.source_partner, pt.slug);
});
test('H14 a batch code shows no "invited you" line', { skip: live }, async () => {
  const pt = await newPartner(); const [code] = (await batch({ partner: pt.slug, session: pt.session, count: 1 })).json.codes;
  const s = await api('/api/invite/start', { body: { code } }); assert.equal(s.json.ok, true); assert.equal(s.json.inviter, null);
  const p = await browser.newPage({ viewport: { width: 1280, height: 860 } }); await p.goto(withQuery(pageUrl, 'invite=' + code)); await p.waitForTimeout(1500);
  const t = await p.locator('body').innerText(); await p.close();
  assert.match(t, /Start/, 'positive control: the opening screen rendered'); assert.doesNotMatch(t, /invited you/i);
});
test('H15 no partner slug, partner name or session label appears in participant-facing text, the map, the map email or the share card', { skip: live }, async () => {
  const pt = await newPartner(); const codes = (await batch({ partner: pt.slug, session: pt.session, count: 2 })).json.codes;
  const leaks = [pt.slug, pt.name, pt.session, 'Ciq'];
  const clean = (what, text) => { assert.ok(text && text.length > 20, 'positive control: ' + what + ' has text'); for (const x of leaks) assert.ok(!text.toLowerCase().includes(x.toLowerCase()), what + ' shows ' + x); };
  const r = await walk({ level: 1, code: codes[0] }); assert.ok(r.reached, 'map not reached');
  clean('the screens', r.all); clean('the map', r.map); clean('the map text (what the email carries)', r.mapText);
  const card = r.map.split(/Share this/i)[1] || ''; assert.ok(card.length > 0, 'no share card'); for (const x of leaks) assert.ok(!card.includes(x), 'share card shows ' + x);
  const s = await api('/api/invite/start', { body: { code: codes[1] } }); clean('the start reply', JSON.stringify(s.json) + ' inviter ok status');
  const f = await api('/api/invite/redeem', { body: person('Lane'), cookie: s.cookie }); assert.equal(f.json.ok, true); clean('the redeem reply', JSON.stringify(f.json));
  const p = await browser.newPage({ viewport: { width: 1280, height: 860 } }); await p.goto(withQuery(pageUrl, 'invite=' + f.json.codes[0])); await p.waitForTimeout(1500);
  const opening = await p.locator('body').innerText(); await p.close(); clean('the opening screen on a hop-1 code', opening);
});
// H16 is H1 to H8 above, unchanged, run in the same suite.

// ---------- $75 checkout (Melissa, Dec 8). Only where payments are on (Stripe configured). ----------
test('P1 with payments on, an ordinary code shows checkout and opens no run; marked free, it starts', { skip: live }, async () => {
  const h = (await api('/api/health')).json; if (!h.payments) return;
  const r = await api('/api/admin/invites', { admin: true, body: { count: 1, note: 'ci' } }); const code = r.json.codes[0];
  const s = await api('/api/invite/start', { body: { code } }); assert.equal(s.json.ok, false); assert.equal(s.json.reason, 'payment_required');
  const p = await browser.newPage({ viewport: { width: 1280, height: 860 } }); await p.goto(withQuery(pageUrl, 'invite=' + code)); await p.waitForTimeout(1500);
  const t = await p.locator('body').innerText(); await p.close(); assert.match(t, /Pay \$75 and start/); assert.match(t, /\$1,075 value, \$75 for this first group/);
  await api('/api/admin/pay-exempt', { admin: true, body: { code, exempt: true } });
  assert.equal((await api('/api/invite/start', { body: { code } })).json.ok, true);
});

// ---------- I. Capture and delivery (phase 4). Written before the code. ----------
const BKEYS = ['governance', 'connectivity', 'coordination', 'literacy', 'process'];
const hitOf = G => [...new Set(G.stalls.map(x => x.hw))].filter(h => BKEYS.includes(h)).sort();
async function leadFor(email) {
  const r = await api('/api/admin/leads?email=' + encodeURIComponent(email), { admin: true });
  assert.equal(r.status, 200, 'admin leads failed: ' + JSON.stringify(r.json)); return r.json.lead;
}
test('I1 the name, organization and email reach the lead store with the barriers hit and the first move', { skip: live }, async () => {
  // The typed run: its first move is in their own words (the chip run skips it, which stores "").
  const r = await run('type', { level: 1, mode: 'type' }); assert.ok(r.reached, 'positive control: the run reached the map');
  const lead = await leadFor(r.email); assert.ok(lead, 'no lead row for ' + r.email);
  assert.equal(lead.first_name, 'Dana'); assert.equal(lead.org, 'Dana'); assert.equal(lead.email, r.email);
  const hit = hitOf(r.G); assert.ok(hit.length > 0, 'positive control: this run hit at least one barrier');
  assert.deepEqual([...lead.barriers].sort(), hit);
  assert.ok(String(r.G.decision || '').length > 0, 'positive control: the run recorded a first move'); assert.equal(lead.first_move, r.G.decision);
  assert.ok(lead.start_with && r.map.includes(lead.start_with), 'where to start is stored and matches the map');
});
// I2 sends a real email, so it runs only on production deploys (Melissa, Dec 6: Resend free plan, keep sends low).
const mailRun = live || (process.env.ROI_SEND_EMAIL === '1' ? false : 'sends a real email: production deploys only (ROI_SEND_EMAIL=1)');
test('I2 the map arrives by email within one minute and matches the on-screen map', { skip: mailRun }, async () => {
  // The one walk per test run that sends a real email (to Resend's test inbox).
  const r = await run('mail', { level: 1, realEmail: true });
  // The lead row is written first and the email id a moment later, so wait up to 20 s for it.
  let lead = null; for (let i = 0; i < 20 && !(lead && lead.email_id); i++) { lead = await leadFor(r.email); if (!(lead && lead.email_id)) await new Promise(res => setTimeout(res, 1000)); }
  assert.ok(lead && lead.email_id, 'no email id on the lead');
  assert.ok(r.mapText.length > 200, 'positive control: the map text is there'); const firstLine = r.mapText.split('\n').find(l => /stuck in|handled/.test(l));
  assert.ok(firstLine && r.map.includes(firstLine), 'positive control: the map text matches the screen');
  // The walk may have finished minutes before this test runs (cached), so time it from the lead row:
  // Resend accepted the email within a minute of the lead, and it shows delivered within a minute of now.
  let e = null; const until = Date.now() + 60e3;
  // The app's Resend key can only send, so CI reads delivery with its own full-access key (GitHub secret RESEND_READ_KEY).
  assert.ok(process.env.ROI_RESEND_READ_KEY, 'ROI_RESEND_READ_KEY is not set (GitHub secret RESEND_READ_KEY)');
  const getEmail = async id => { const res = await fetch('https://api.resend.com/emails/' + id, { headers: { authorization: 'Bearer ' + process.env.ROI_RESEND_READ_KEY } }); return res.ok ? res.json() : null; };
  do { e = await getEmail(lead.email_id); if (e && e.last_event === 'delivered') break; await new Promise(res => setTimeout(res, 3000)); } while (Date.now() < until);
  assert.ok(e, 'positive control: Resend knows this email');
  assert.ok(Date.parse(e.created_at) - Date.parse(lead.created_at) < 60e3, 'sent more than a minute after the map');
  assert.equal(e.last_event, 'delivered', 'not delivered: ' + e.last_event);
  assert.ok(String(e.text).includes(r.mapText), 'the email carries the map exactly as shown');
});
test('I3 the booking button opens the real calendar', async () => {
  const r = await exec(); assert.ok(r.book, 'no booking button on the map');
  const u = new URL(r.book); assert.equal(u.origin, 'https://cal.com'); assert.match(u.pathname, /^\/melissa\.m\.reeve\/[\w-]+$/);
  assert.equal(u.searchParams.get('email'), r.email, 'the booking page is prefilled with their email');
  const res = await fetch(u, { redirect: 'follow' }); assert.equal(res.status, 200, 'calendar page did not load');
});

// ---------- J. Voice on the live site (phase 5). Written before the code. ----------
// The real voice script (public/roi/voice.js) logs each line to window.__voiceLog:
// { text, at (speak called, ms), playing (audio started, ms) | null, error | null }.
const voiceLive = process.env.ROI_URL ? false : 'needs a live build (ROI_URL)';
async function voicePage() {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
  await p.goto(withQuery(pageUrl, 'invite=' + await freshCode())); await p.waitForTimeout(800);
  return { b, p };
}
// A person takes at least a moment on each screen. Move on only once the newest line has had 1.5 s,
// so a screen that arrives late (the sorter thinking) is not skipped before it can speak.
// The sorter's thinking screen ("…") is silent, so wait it out first: otherwise the walk can click straight
// through the screen that follows before its line has a chance to play.
const settle = async p => { await p.waitForTimeout(1500); await p.waitForFunction(() => { const s = document.querySelector('#say'); return !s || s.textContent.trim() !== '\u2026'; }, null, { timeout: 30000 }).catch(() => {}); for (let i = 0; i < 40; i++) { const gap = await p.evaluate(() => { const l = window.__voiceLog || []; return l.length ? performance.now() - l[l.length - 1].at : 1e9; }); if (gap >= 1500) return; await p.waitForTimeout(1500 - gap + 50); } };
const vlog = p => p.evaluate(() => (window.__voiceLog || []).map(x => ({ ...x })));
// Moves one screen on, whatever the screen asks for (a pick, an answer, a button). Waits while the sorter thinks.
const nextScreen = async p => {
  for (let i = 0; i < 40; i++) {
    const v = async sel => (await p.locator(sel).count()) > 0;
    if (await v('.pk:visible')) return p.locator('.pk:visible').first().click();
    if (await v('#firstpick:visible')) { await p.selectOption('#firstpick', { index: 1 }); return p.click('#controls .btn.primary'); }
    if (await v('#field:visible')) { await p.fill('#field', 'Security reviews every request'); return p.press('#field', 'Enter'); }
    if (await v('.fld input:visible')) { for (const el of await p.locator('.fld input:visible').all()) await el.fill((await el.getAttribute('type')) === 'email' ? 'dana+voice@example.com' : 'Dana'); return p.click('#controls .btn.primary'); }
    // A tick-box screen with nothing ticked: tick the first box, so the walk meets a barrier and reaches the end.
    if (await v('#controls .btn.chk:visible') && !(await v('#controls .btn.chk[aria-checked="true"]'))) await p.locator('#controls .btn.chk:visible:not(.none)').first().click();
    if (await v('#controls .btn.primary:visible')) return p.locator('#controls .btn.primary:visible').first().click();
    if (await v('#controls .btn:visible')) return p.locator('#controls .btn:visible').first().click();
    await p.waitForTimeout(250);
  }
};
test('J1 every screen speaks within one second of appearing', { skip: voiceLive }, async () => {
  const { b, p } = await voicePage();
  try {
    await p.waitForTimeout(1500);
    for (let i = 0; i < 9; i++) { await nextScreen(p); await settle(p); } // nine moves: the opening is silent by design (no sound before a click), and the sorter can hold a screen
    const log = await vlog(p);
    assert.ok(log.length >= 6, 'positive control: at least six lines were spoken, got ' + log.length);
    for (const x of log) {
      assert.equal(x.error, null, 'voice error on: ' + x.text.slice(0, 60));
      assert.ok(x.playing !== null && x.playing - x.at < 1000, 'slow or silent (' + (x.playing === null ? 'never played' : (x.playing - x.at) + ' ms') + '; response ' + (x.res ? Math.round(x.res - x.at) + ' ms, ' + x.source : 'none') + (x.replaced ? ', replaced by the next line' : '') + '): ' + x.text.slice(0, 60));
    }
  } finally { await b.close(); }
});
test('J2 "Voice off" stops speech at once and stays off for the run', { skip: voiceLive }, async () => {
  const { b, p } = await voicePage();
  try {
    await nextScreen(p);
    for (let i = 0; i < 20 && !(await vlog(p)).some(x => x.playing !== null); i++) await p.waitForTimeout(100);
    assert.ok((await vlog(p)).some(x => x.playing !== null), 'positive control: something was playing');
    await p.click('#voice'); const offAt = await p.evaluate(() => performance.now());
    await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => window.__voiceAudioPlaying()), false, 'still playing 200 ms after Voice off');
    assert.match(await p.locator('#voice').innerText(), /Voice off/);
    for (let i = 0; i < 3; i++) { await nextScreen(p); await p.waitForTimeout(1200); }
    const after = (await vlog(p)).filter(x => x.at > offAt);
    assert.equal(after.length, 0, 'spoke after Voice off: ' + after.map(x => x.text.slice(0, 40)).join(' | '));
    assert.match(await p.locator('#voice').innerText(), /Voice off/, 'still off three screens later');
  } finally { await b.close(); }
});
// Dec 6: Melissa chose the browser's own dictation. A real microphone cannot run in CI, so the browser's
// speech recognition is replaced by a stand-in that 'hears' one sentence; everything after it is the live page.
test('J3 the mic turns speech into text in the answer box', { skip: voiceLive }, async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
  try {
    await p.addInitScript(() => { window.__voiceDry = true;
      window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => { const r = [{ transcript: 'Security reviews every request' }]; r.isFinal = true; this.onresult({ resultIndex: 0, results: [r] }); }, 100); } stop() { setTimeout(() => this.onend && this.onend(), 10); } }; });
    await p.goto(withQuery(pageUrl, 'invite=' + await freshCode())); await p.waitForTimeout(800);
    for (let i = 0; i < 40 && !(await p.locator('#field:visible').count()); i++) { await nextScreen(p); await p.waitForTimeout(400); }
    assert.ok(await p.locator('#field').isVisible(), 'positive control: an answer box appeared');
    assert.ok(await p.locator('#mic').isVisible(), 'the mic button shows where the browser can take dictation');
    await p.click('#mic'); await p.waitForTimeout(400);
    assert.equal(await p.inputValue('#field'), 'Security reviews every request');
  } finally { await b.close(); }
});

// ---------- K. Melissa's tweak round, Dec 6. Written before the screens changed. ----------
async function livePage(init) {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
  await p.addInitScript(() => { window.__voiceDry = true; }); if (init) await p.addInitScript(init);
  await p.goto(withQuery(pageUrl, 'invite=' + await freshCode())); await p.waitForTimeout(800); return { b, p };
}
const say = p => p.locator('#say').innerText();
async function driveTo(p, until, max = 80) { for (let i = 0; i < max; i++) { if (await until()) return true; await nextScreen(p); await p.waitForTimeout(300); } return until(); }
test('K1 Back returns to the screen before, on every screen, and the run carries on', { skip: voiceLive }, async () => {
  const { b, p } = await livePage();
  try {
    assert.equal(await p.locator('#goback').isVisible(), false, 'no Back on the opening screen');
    await nextScreen(p); await p.waitForTimeout(300); const setup = await say(p);
    await nextScreen(p); await p.waitForTimeout(300); assert.notEqual(await say(p), setup, 'positive control: moved on');
    await p.click('#goback'); await p.waitForTimeout(300); assert.equal(await say(p), setup, 'Back shows the screen before');
    // Deeper: answer the first conversation, then go Back to its question.
    assert.ok(await driveTo(p, async () => /How did you roll AI out/.test(await say(p))), 'positive control: reached the first question');
    await nextScreen(p); await p.locator('#controls .btn.chk').first().waitFor({ timeout: 30000 });
    assert.doesNotMatch(await say(p), /How did you roll AI out/, 'positive control: moved past the question');
    await p.click('#goback'); await p.waitForTimeout(500);
    assert.match(await say(p), /How did you roll AI out/, 'Back from the sorter screen returns to the question');
    assert.match(await p.locator('#days').innerText(), /^\d+$/);
    assert.ok(await driveTo(p, async () => p.locator('.map').isVisible(), 150), 'the run still reaches the map after going back');
    assert.ok(await p.locator('#goback').isVisible(), 'Back is on the map too');
  } finally { await b.close(); }
});
test('K2 every tick-box screen offers "None of the above", and it clears the others', { skip: voiceLive }, async () => {
  const { b, p } = await livePage();
  try {
    assert.ok(await driveTo(p, async () => /How did you roll AI out/.test(await say(p))));
    await p.fill('#field', 'Security reviews every request and IT owns it'); await p.press('#field', 'Enter');
    // The real sorter takes a few seconds and may ask one follow-up; wait for the confirm screen instead of clicking past it.
    const noneShown = async () => (await p.locator('#controls .btn.chk.none').count()) > 0;
    for (let i = 0; i < 3 && !(await noneShown()); i++) {
      await p.waitForFunction(() => document.querySelector('#controls .btn.chk.none') || document.querySelector('#field:not([disabled])') && document.querySelector('#field').offsetParent, null, { timeout: 45000 }).catch(() => {});
      if (!(await noneShown()) && await p.locator('#field:visible').count()) { await p.fill('#field', 'Two teams built the same tool and nobody knew'); await p.press('#field', 'Enter'); await p.waitForTimeout(800); }
    }
    assert.ok(await noneShown(), 'no "None of the above" on the confirm screen');
    const none = p.locator('#controls .btn.chk.none'); assert.match(await none.innerText(), /None of the above/);
    await none.click();
    assert.equal(await p.locator('#controls .btn.chk[aria-checked="true"]:not(.none)').count(), 0, 'None clears every other box');
    assert.equal(await none.getAttribute('aria-checked'), 'true');
    await p.click('#controls .btn.primary'); await p.waitForTimeout(500);
    assert.match(await say(p), /isn't where your return is stuck/, 'none of the above means no barrier from that answer');
  } finally { await b.close(); }
});
test('K3 the email screen can send the simulation to two people, and the map still shows', { skip: voiceLive }, async () => {
  const { b, p } = await livePage(); const sent = [];
  p.on('request', r => { if (r.url().endsWith('/api/invite/send')) sent.push(JSON.parse(r.postData())); });
  try {
    assert.ok(await driveTo(p, async () => (await p.locator('#f_inv').count()) > 0, 200), 'positive control: reached the email screen');
    assert.equal(await p.locator('#f_inv1').isVisible(), false, 'the two fields wait for the checkbox');
    await p.fill('#f_email', 'dana+k3@example.com'); await p.check('#f_inv');
    assert.equal(await p.locator('#f_inv1').isVisible(), true);
    await p.fill('#f_inv1', 'avery+k3@example.com'); await p.fill('#f_inv2', 'sam+k3@example.com');
    await p.click('#controls .btn.primary');
    await p.locator('.map').waitFor({ timeout: 20000 }); await p.waitForTimeout(1500);
    assert.deepEqual(sent.map(x => x.emails), [['avery+k3@example.com', 'sam+k3@example.com']]);
  } finally { await b.close(); }
});
test('K4 the map downloads as a branded PDF', { skip: voiceLive }, async () => {
  const { b, p } = await livePage();
  try {
    assert.ok(await driveTo(p, async () => p.locator('.map').isVisible(), 200), 'positive control: reached the map');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('#mappdf')]);
    const buf = fs.readFileSync(await dl.path()); assert.equal(buf.slice(0, 5).toString(), '%PDF-'); assert.ok(buf.length > 20000, 'a real document, with the logo and fonts');
    // What clears it links to the offering.
    const links = await p.locator('.map .mrows a').evaluateAll(a => a.map(x => x.href));
    assert.ok(links.length > 0 && links.every(h => h.startsWith('https://hyperadaptive.solutions/programs/')), 'offering links: ' + links.join(' '));
  } finally { await b.close(); }
});
test('K5 the model can be downloaded, with its CC BY credit, and progress shows through the diagnostic', { skip: voiceLive }, async () => {
  const { b, p } = await livePage(); const steps = [];
  try {
    assert.ok(await driveTo(p, async () => { const v = await p.locator('#prog').isVisible(); if (v) steps.push(await p.locator('#prog .t').innerText()); return (await p.locator('.dl a').count()) > 0; }, 150), 'no model download');
    const a = p.locator('.dl a'); assert.match(await a.innerText(), /Download the Hyperadaptive Model/); assert.match(await p.locator('.dl').innerText(), /CC BY 4\.0/);
    const res = await p.request.get(new URL(await a.getAttribute('href'), p.url()).toString()); assert.equal(res.status(), 200); assert.equal((await res.body()).slice(0, 5).toString(), '%PDF-');
    assert.ok(steps.length > 0, 'positive control: progress was visible'); assert.match(steps[0], /^Step 1 of \d+$/);
    assert.ok(await driveTo(p, async () => (await p.locator('#f_inv').count()) > 0, 150));
    const t = await p.locator('#prog .t').innerText(), [, i, n] = t.match(/Step (\d+) of (\d+)/); assert.equal(i, n, 'the email screen is the last step: ' + t);
  } finally { await b.close(); }
});

// ---------- L. The admin panel (Dec 6). Written before the page. ----------
const adminUrl = () => { const u = new URL(pageUrl); u.pathname = '/admin'; return u.toString(); };
async function adminPage() {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage();
  await p.goto(adminUrl()); await p.waitForSelector('#adm-pw, .adm-top', { timeout: 20000 }); return { b, ctx, p };
}
// Wait for the outcome (the panel, or an error), not a fixed time: the live server loads the lists after sign-in.
async function signInAs(p, pw) {
  await p.fill('#adm-pw', pw); await p.click('.signin button[type=submit]');
  await p.waitForFunction(() => document.querySelector('.adm-top') || (document.querySelector('.signin .err') || {}).textContent, null, { timeout: 20000 }).catch(() => {});
}
const adminLive = process.env.ROI_URL && process.env.ROI_ADMIN_SECRET ? false : 'needs a live build (ROI_URL) with ROI_ADMIN_SECRET';
test('L1 without the password, /admin shows only the sign-in, and the lists refuse', { skip: adminLive }, async () => {
  const { b, p } = await adminPage();
  try {
    assert.ok(await p.locator('#adm-pw').isVisible(), 'positive control: the sign-in shows');
    assert.equal(await p.locator('#adm-codes, #adm-leads, #adm-partners, .adm-top').count(), 0, 'no panel before sign-in');
    for (const path of ['/api/admin/codes', '/api/admin/leads']) assert.equal((await api(path)).status, 403, path);
  } finally { await b.close(); }
});
test('L2 a wrong password shows an error and the page stays locked', { skip: adminLive }, async () => {
  const { b, p } = await adminPage();
  try {
    await signInAs(p, 'not-the-password-' + Date.now());
    assert.match(await p.locator('.signin .err').innerText(), /isn't right|Locked/);
    assert.equal(await p.locator('.adm-top').count(), 0, 'still locked');
    assert.equal((await api('/api/admin/login', { body: { password: 'nope' } })).status, 401);
  } finally { await b.close(); }
});
test('L3 signed in, issuing codes shows the new links, and the codes list shows them unused with the note', { skip: adminLive }, async () => {
  const { b, p } = await adminPage();
  try {
    await signInAs(p, process.env.ROI_ADMIN_SECRET);
    assert.ok(await p.locator('.adm-top').isVisible(), 'signed in');
    const note = 'ci L3 ' + Date.now();
    await p.fill('#adm-count', '2'); await p.fill('#adm-note', note); await p.click('form.form button.primary');
    await p.locator('.issued').waitFor({ timeout: 15000 });
    const links = await p.locator('.issued .links li').allInnerTexts();
    assert.equal(links.length, 2, 'two links'); for (const l of links) assert.match(l, /\?invite=[A-Z0-9]{6}$/);
    const code = links[0].split('=').pop();
    await p.uncheck('.hide input'); // the note starts with ci, so it counts as test data
    const row = p.locator('#adm-codes tr', { hasText: code }); await row.waitFor({ timeout: 15000 });
    assert.match(await row.innerText(), /Unused/); assert.ok((await row.innerText()).includes(note));
    assert.equal((await api('/api/admin/invites?code=' + code, { admin: true })).json.invite.note, note, 'the note is stored');
    await p.check('.hide input'); assert.equal(await p.locator('#adm-codes tr', { hasText: code }).count(), 0, 'hide test data hides it');
  } finally { await b.close(); }
});
test('L4 a finished run shows in leads, with who invited them', { skip: adminLive }, async () => {
  const stamp = Date.now(), a = await apiRun(await freshCode(), { firstName: 'Ines', email: `l4a-${stamp}@example.com` }); assert.equal(a.json.ok, true);
  const s = await api('/api/invite/start', { body: { code: a.json.codes[0] } }); assert.equal(s.json.ok, true);
  const r = await api('/api/invite/redeem', { body: { firstName: 'Lena', email: `l4b-${stamp}@example.com` }, cookie: s.cookie }); assert.equal(r.json.ok, true);
  const lead = await api('/api/lead', { cookie: r.cookie, body: { first: 'Lena', last: 'Park', org: 'Northwind', email: `l4b-${stamp}@example.com`, barriers: ['governance', 'literacy'], startWith: 'AI Councils', firstMove: 'AI Councils: approvals take six weeks', mapText: 'map' } });
  assert.equal(lead.json.ok, true, 'lead stored: ' + JSON.stringify(lead.json));
  const { b, p } = await adminPage();
  try {
    await signInAs(p, process.env.ROI_ADMIN_SECRET); await p.click('nav button:has-text("Leads")');
    await p.fill('#adm-q', `l4b-${stamp}`);
    assert.equal(await p.locator('#adm-leads tr', { hasText: `l4b-${stamp}` }).count(), 0, 'example.com leads are hidden as test data');
    await p.uncheck('.hide input');
    const row = p.locator('#adm-leads tr', { hasText: `l4b-${stamp}` }); await row.waitFor({ timeout: 15000 });
    const t = await row.innerText();
    for (const want of ['Lena Park', 'Northwind', 'Governance, Literacy', 'AI Councils', 'approvals take six weeks', `l4a-${stamp}@example.com`]) assert.ok(t.includes(want), 'missing ' + want + ' in ' + t);
  } finally { await b.close(); }
});
test('L5 the admin secret never reaches the browser, and the sign-in cookie is httpOnly', { skip: adminLive }, async () => {
  const { b, ctx, p } = await adminPage(); const bodies = [];
  p.on('response', async (res) => { const ct = res.headers()['content-type'] || ''; if (/javascript|html|json/.test(ct)) bodies.push(await res.text().catch(() => '')); });
  try {
    await p.reload(); await p.waitForSelector('#adm-pw'); await signInAs(p, process.env.ROI_ADMIN_SECRET);
    assert.ok(await p.locator('.adm-top').isVisible(), 'positive control: signed in'); await p.waitForTimeout(800);
    assert.ok(bodies.length > 3, 'positive control: responses were read');
    assert.ok(!bodies.some((x) => x.includes(process.env.ROI_ADMIN_SECRET)), 'the secret appeared in a response');
    const ck = (await ctx.cookies()).find((c) => c.name === 'roi_admin');
    assert.ok(ck, 'the sign-in cookie is set'); assert.equal(ck.httpOnly, true); assert.equal(ck.sameSite, 'Strict');
    assert.ok(!(await p.evaluate(() => document.cookie)).includes('roi_admin'), 'scripts cannot read it');
    await p.click('.adm-top .link'); await p.waitForSelector('#adm-pw');
    assert.equal(await p.evaluate(() => fetch('/api/admin/codes').then((r) => r.status)), 403, 'signed out means locked');
  } finally { await b.close(); }
});
test('M5 the reset page shows why a link is refused, and the sign-in offers "Forgot password?"', { skip: adminLive }, async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  try {
    const u = new URL(pageUrl); u.pathname = '/admin/reset'; u.searchParams.set('token', 'A'.repeat(43));
    await p.goto(u.toString()); await p.waitForSelector('#adm-new1');
    await p.fill('#adm-new1', 'correct horse battery'); await p.fill('#adm-new2', 'correct horse battery'); await p.click('form.signin button[type=submit]');
    await p.waitForFunction(() => (document.querySelector('.signin .err') || {}).textContent, null, { timeout: 15000 });
    assert.match(await p.locator('.signin .err').innerText(), /isn't valid/);
    assert.equal(await p.locator('#adm-reset-done').count(), 0, 'no success for a made-up link');
    await p.goto(adminUrl()); await p.waitForSelector('#adm-pw');
    assert.ok(await p.locator('#adm-forgot').isVisible(), 'Forgot password? is offered'); // not clicked here: it would email Melissa on every test run
  } finally { await b.close(); }
});
