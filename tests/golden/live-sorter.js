// Adapter for golden.test.js (ROI_SORTER=tests/golden/live-sorter.js).
// Sends each golden answer to the real /api/sort route, so the golden run tests
// what ships: the prompt, the model, the server-side validation and the retry.
//   SORTER_URL  base URL of a running build (default http://localhost:3000)
//   BYPASS      Vercel Protection Bypass for Automation secret, for previews
//   ROI_ADMIN_SECRET  the sorter answers only inside a run (spend limits, Dec 6); the admin header lets the golden run through
//   GOLDEN_OUT  optional file: each answer and what came back, for the report
// A "fallback" from the route counts as returning nothing, so it fails G3
// honestly rather than being hidden.
const fs = require('node:fs');
const BASE = (process.env.SORTER_URL || 'http://localhost:3000').replace(/\/$/, '');
const TOPIC = { 'Rollout': 'rollout', 'ROI number': 'roi', 'AI strategy': 'strategy' };
const LIMIT = 4; let active = 0; const queue = [];
const slot = () => new Promise(r => { if (active < LIMIT) { active++; r(); } else queue.push(r); });
const free = () => { const n = queue.shift(); if (n) n(); else active--; };
const out = [];
module.exports = async (conversation, answer) => {
  const topic = TOPIC[conversation]; if (!topic) throw new Error('unknown conversation ' + conversation);
  await slot();
  try {
    const headers = { 'content-type': 'application/json' };
    if (process.env.BYPASS) headers['x-vercel-protection-bypass'] = process.env.BYPASS;
    if (process.env.ROI_ADMIN_SECRET) headers['x-admin-secret'] = process.env.ROI_ADMIN_SECRET;
    const res = await fetch(BASE + '/api/sort', { method: 'POST', headers, body: JSON.stringify({ topic, answer }) });
    const body = res.ok ? await res.json() : { result: 'http_' + res.status };
    const got = body.result === 'ask' ? 'ask' : body.result === 'barriers' ? body.barriers : [];
    out.push({ conversation, answer, result: body.result, got });
    if (process.env.GOLDEN_OUT) fs.writeFileSync(process.env.GOLDEN_OUT, JSON.stringify(out, null, 1));
    return got;
  } finally { free(); }
};
