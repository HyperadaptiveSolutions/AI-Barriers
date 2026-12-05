// The prebuild env check fails the build when a required variable is missing,
// a placeholder, or the wrong shape, and passes when every one is well formed.
// Copied in pattern from terrain-read's required-env guard.
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process'); const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'check-required-env.mjs');
const run = (env, args = []) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
const SPEC = path.join(ROOT, 'tests', 'fixtures', 'required-env.fixture.json');

// Changed in phase 2 (was "passes with no variables in phase 0"): the live list
// now requires ANTHROPIC_API_KEY, so it fails without it and passes with it.
test('the live list fails without the sorter key and passes with a well-formed one', () => {
  const miss = run({}); assert.equal(miss.status, 1); assert.match(miss.stderr, /ANTHROPIC_API_KEY is not set/);
  const r = run({ ANTHROPIC_API_KEY: 'sk-ant-k7Qp2vLm9Rt4Wz8Yb3Nc6Hd1Jf5Gs0Ax' }); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /check-required-env: 1 vars present/);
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
