# STATE: where the build is

Read this at the start of every session. Update it before you finish.

## December 5, 2026: seed commit
- Nothing is built. This repository holds the constitution, the spec, the tests and the approved prototype.
- `tests/acceptance/roi.acceptance.test.js`: 24 tests. 16 pass against `reference/prototype-v13.html`. 8 are marked todo (H1 to H8, the invite gate).
- `tests/golden/golden.test.js`: 5 tests, 0 passing with the keyword baseline (35% exact match). This is the bar for the sorter.
- Next: phase 0 in `CLAUDE.md`.

## December 5, 2026: repo cleanup
- Moved the seed out of `AI-Barriers-seed/` to the repo root. Removed the seed zip, `.DS_Store` and the duplicate `CLAUDE_1.md`. Added `.gitignore`.
- Found: `reference/prototype-src/app.tpl.js` is not complete. `assemble.py` fills six placeholders from files that are not in this repo, and swaps "headwinds" for "barriers". The complete approved source, including every asset as base64, is `reference/prototype-v13.html`. Port from that file.
- Suites re-run after the move: acceptance 16 pass, 8 todo. Golden 0 of 5.

## December 5, 2026: phase 0 skeleton (built, local build green; Vercel deploy not yet confirmed)
- Next.js 15.5 app. Routes: `/` (placeholder, "TODO: copy"), `/api/health` (200, `{ ok, commit }`).
- `prebuild`: `scripts/check-required-env.mjs` (list in `scripts/lib/required-env.json`, empty for phases 0 and 1) and `scripts/content-lint.mjs` (R4 bans in `scripts/lib/content-bans.json`). `postbuild`: `scripts/ci-check-bundle-no-service-role.mjs` (R8). All three copied in pattern from terrain-read.
- New tests in `tests/rules/` (node:test, `npm test`): 14 pass. Health test runs against local `next start`, or `BASE_URL` (+ `BYPASS` for Vercel preview protection).
- Playwright is locked at 1.63.0 in package-lock to match the browser installed in Claude's cloud sandbox.
- Next: confirm the Vercel deploy log, then phase 1.

## Environment
- Vercel: Melissa is creating the project (Dec 5). Plan: Vercel Authentication on for previews, Protection Bypass for Automation for tests. Production not password protected; the invite gate is the protection.
- Supabase: not needed until phase 3. Move to Pro before the January pilot (free projects pause when idle).
- No environment variables are needed yet.
