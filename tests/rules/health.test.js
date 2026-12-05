// Phase 0: GET /api/health answers 200 with { ok: true } and the commit it was
// built from, so a deploy can be matched to a commit. Runs against BASE_URL
// (a preview) or, by default, a local `next start` of the current build.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
let base = process.env.BASE_URL, srv;
test.before(async () => {
  if (base) return;
  srv = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['start', '-p', '3107'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = 'http://localhost:3107';
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/api/health'); return; } catch { await new Promise(r => setTimeout(r, 500)); } }
});
test.after(() => { if (srv) process.kill(-srv.pid); });
const get = p => fetch(base + p + (process.env.BYPASS ? (p.includes('?') ? '&' : '?') + 'x-vercel-protection-bypass=' + process.env.BYPASS : ''));

test('GET /api/health is 200 with ok true and a commit field', async () => {
  const r = await get('/api/health'); assert.equal(r.status, 200);
  const b = await r.json(); assert.equal(b.ok, true); assert.ok('commit' in b, 'no commit field');
  assert.equal(r.headers.get('cache-control'), 'no-store');
});
