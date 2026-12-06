// The prebuild env check fails the build when a required variable is missing,
// a placeholder, or the wrong shape, and passes when every one is well formed.
// Copied in pattern from terrain-read's required-env guard.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'check-required-env.mjs');
const run = (env, args = []) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
const SPEC = path.join(ROOT, 'tests', 'fixtures', 'required-env.fixture.json');

// Changed in phase 2 (was "passes with no variables in phase 0") and again in phase 3:
// the live list requires the sorter key plus the invite gate's four variables.
// Changed again in phase 4: the Resend key for the map email.
const LIVE_OK = { ANTHROPIC_API_KEY: 'sk-ant-k7Qp2vLm9Rt4Wz8Yb3Nc6Hd1Jf5Gs0Ax', SUPABASE_URL: 'https://abcdwxyzqrstuvklmnop.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_Q7m2Lp9Vt4Rw8Yk3Nc6Hd1Jf5G', SESSION_SECRET: 'Tz8Kq3Vm6Wp1Rb9Ys4Lc7Nd2Hf5Gj0XaE', ADMIN_SECRET: 'Pd4Mx8Qn2Wr7Ts1Ky5Lb9Vc3H', RESEND_API_KEY: 're_Hq7Lm2Vp9Tx4Wk8Zc3Nb6Df1' };
test('the live list fails without each phase 2, 3 and 4 variable and passes with all of them', () => {
  for (const k of Object.keys(LIVE_OK)) { const { [k]: _, ...rest } = LIVE_OK; const miss = run(rest); assert.equal(miss.status, 1, k); assert.match(miss.stderr, new RegExp(k + ' is not set')); }
  const r = run(LIVE_OK); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /check-required-env: 6 vars present/);
});
test('a missing variable fails the build and names it', () => {
  const r = run({}, [SPEC]); assert.equal(r.status, 1);
  assert.match(r.stderr, /FIXTURE_SECRET is not set/);
});
test('a placeholder value fails', () => {
  const r = run({ FIXTURE_SECRET: 'change-me-to-something-long', FIXTURE_KEY: 'sk-ant-abcdefghijklmnopqrstuv' }, [SPEC]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FIXTURE_SECRET contains 'change-me'/);
});
test('a wrong-shape value fails', () => {
  const r = run({ FIXTURE_SECRET: 'k7Qp2vLm9Rt4Wz8Yb3Nc6Hd1Jf5Gs0Ax', FIXTURE_KEY: 'sb_secret_abcdefghijklmnopqrstuv' }, [SPEC]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FIXTURE_KEY is a Supabase key/);
});
test('well-formed values pass', () => {
  const r = run({ FIXTURE_SECRET: 'k7Qp2vLm9Rt4Wz8Yb3Nc6Hd1Jf5Gs0Ax', FIXTURE_KEY: 'sk-ant-abcdefghijklmnopqrstuv' }, [SPEC]);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /2 vars present and well-formed/);
});
