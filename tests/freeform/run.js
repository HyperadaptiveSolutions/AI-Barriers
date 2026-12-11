// Free-form scorecard (Dec 11): messy, spoken-style answers through a running
// build's /api/sort, /api/credit and /api/read, scored against expected labels.
// tuned.json: the 32 answers the Dec 11 fixes were tuned on. fresh.json: 20
// written before any fix was run, so they are the honest check. Labels are
// Claude's reading of Melissa's five barriers, not Melissa's; she may relabel.
// Not a gate: it prints a scorecard and every reflection for a person to read.
//   SORTER_URL, BYPASS, ROI_ADMIN_SECRET as for tests/golden/live-sorter.js
//   FREEFORM_OUT  optional file for the raw results
const fs = require('node:fs'); const path = require('node:path');
const BASE = (process.env.SORTER_URL || 'http://localhost:3000').replace(/\/$/, '');
const headers = { 'content-type': 'application/json' };
if (process.env.BYPASS) headers['x-vercel-protection-bypass'] = process.env.BYPASS;
if (process.env.ROI_ADMIN_SECRET) headers['x-admin-secret'] = process.env.ROI_ADMIN_SECRET;
const post = (route, body) => fetch(BASE + route, { method: 'POST', headers, body: JSON.stringify(body) }).then(r => r.ok ? r.json() : { http: r.status }).catch(e => ({ err: String(e) }));
const BANS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'scripts/lib/content-bans.json'), 'utf8'));
const S = { governance: 'Gov', connectivity: 'Conn', coordination: 'Coord', literacy: 'Lit', process: 'Proc' };
const f = l => l === 'ask' ? 'ask' : (l.map(k => S[k]).join(', ') || 'none');

async function score(file) {
  const A = JSON.parse(fs.readFileSync(path.join(__dirname, file), 'utf8'));
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < A.length) { const a = A[i++];
    const body = { topic: a.topic, answer: a.answer };
    const [sort, credit, read] = await Promise.all([post('/api/sort', body), post('/api/credit', body), post('/api/read', body)]);
    out.push({ a, sort, credit, read }); } }));
  out.sort((x, y) => A.indexOf(x.a) - A.indexOf(y.a));
  const t = { n: A.length, bar: 0, blank: 0, blankN: 0, cred: 0, credN: 0, falseCred: 0, phr: 0, phrN: 0, refl: 0, bad: 0 };
  const rows = [];
  for (const { a, sort, credit, read } of out) {
    const rd = read && typeof read.substance === 'boolean' ? read : null;
    let got = sort.result === 'ask' ? 'ask' : Array.isArray(sort.barriers) ? sort.barriers : [];
    // What the screen does: no barriers and no substance means the follow-up question.
    if (Array.isArray(got) && !got.length && rd && rd.substance === false) got = 'ask';
    let ok;
    if (a.core === 'ask') { t.blankN++; ok = got === 'ask'; if (ok) t.blank++; }
    else ok = got !== 'ask' && a.core.every(k => got.includes(k)) && got.every(k => a.core.includes(k) || a.ok.includes(k));
    if (ok) t.bar++;
    const cw = (credit && credit.working) || [];
    if (a.credit.length) { t.credN++; if (cw.length && cw.every(k => a.credit.includes(k))) t.cred++; }
    else if (cw.length) t.falseCred++;
    if (Array.isArray(got)) for (const k of got) { t.phrN++; if (rd && rd.phrases && rd.phrases[k]) t.phr++; }
    const line = rd ? rd.reflection : '';
    if (line && a.core !== 'ask') t.refl++;
    const banned = line && (BANS.words.some(w => new RegExp(w.pattern, w.flags).test(line)) || BANS.names.some(n => line.includes(n)) || /scam|https?:|www\./i.test(line));
    if (banned) t.bad++;
    rows.push(`| ${a.id} | ${a.style} | ${f(a.core)} | ${f(got)} ${ok ? '' : '**miss**'} | ${f(a.credit)} | ${f(cw)} | ${line || '(none)'} | ${rd && rd.gist ? rd.gist : ''} |`);
  }
  const pc = (x, n) => `${x} of ${n}` + (n ? ` (${Math.round(100 * x / n)}%)` : '');
  console.log(`\n## ${file}\n`);
  console.log(`| Check | Result |\n|---|---|`);
  console.log(`| Barriers right (incl. follow-ups) | ${pc(t.bar, t.n)} |`);
  console.log(`| Non-answers get the follow-up | ${pc(t.blank, t.blankN)} |`);
  console.log(`| Clear wins credited | ${pc(t.cred, t.credN)} |`);
  console.log(`| Credit where none expected | ${t.falseCred} |`);
  console.log(`| Proposed barriers with their own words under them | ${pc(t.phr, t.phrN)} |`);
  console.log(`| Answers with a written read | ${pc(t.refl, t.n - t.blankN)} |`);
  console.log(`| Written reads that broke a rule | ${t.bad} |`);
  console.log(`\n| # | Style | Expected | Got | Expected credit | Credit | Written read | Short quote |\n|---|---|---|---|---|---|---|---|`);
  console.log(rows.join('\n'));
  return out;
}
(async () => {
  const all = {};
  for (const file of ['fresh.json', 'tuned.json']) all[file] = await score(file);
  if (process.env.FREEFORM_OUT) fs.writeFileSync(process.env.FREEFORM_OUT, JSON.stringify(all, null, 1));
})();
