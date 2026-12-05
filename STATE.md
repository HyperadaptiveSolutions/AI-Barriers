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

## December 5, 2026: phase 0 deployed
- Vercel built 50c5403 (deploy dpl_ELFmWfU4tVw5QAv6E2FJUQPqeEov). Build log shows env check, content lint and bundle check passing. `/api/health` on the deploy: 200, `{"ok":true,"commit":"50c5403..."}`.

## December 5, 2026: phase 1 port (merged to main 2338121, production READY behind Vercel Authentication on all deployments)
- `scripts/extract-prototype.mjs` (`npm run prototype:extract`) splits v13 into `public/fonts`, `public/img`, `public/roi/engine.js` (script, verbatim), `src/roi/roi.css` and `src/roi/markup.ts`. Generated files: re-run the script, never hand-edit.
- `src/app/page.tsx` renders the markup and loads the engine after hydration. Test hooks unchanged.
- Acceptance against local `next start`: 16 pass, 8 todo (red first: 0 of 16 against the phase 0 placeholder). Screenshots of v13 and the port match pixel for pixel at 1280px and 390px, opening screen and the screen after Start.
- Content lint: a hidden `<img>` that only holds the model file no longer counts as the graphic showing (v13's `#modelimg`). The credit renders with the figure (B2).
- `.github/workflows/acceptance.yml` runs rules + acceptance against every Vercel deploy. Needs the GitHub secret `VERCEL_AUTOMATION_BYPASS_SECRET`. Claude's sandbox cannot reach *.vercel.app, so CI is where preview evidence comes from.
- The prototype still uses `window.claude` (absent on the live site, so it falls back) and keyword `classify` for typed answers. Phase 2 replaces the keyword path (R3).
- Copy to review before launch (Melissa's words, unchanged): the about box says "In this prototype, what you type is read by Claude".

## Next: phase 2 (plan sent, awaiting approval)
- Found in the port: with a model, `classify` applies its read with no confirm step (breaks R2); without one it pre-ticks by keyword (breaks R3). Two other model uses on the one-level-down path are out of phase 2 scope unless Melissa says otherwise.
- Acceptance workflow did not start on the 2338121 deploy (no Actions run on the commit). Asked Melissa to check the Actions tab.

## Environment
- Vercel: project ai-barriers. Vercel Authentication on ALL deployments until phase 3 (switch back to Standard then). Previews Protection Bypass for Automation for tests. Production not password protected; the invite gate is the protection.
- Supabase: not needed until phase 3. Move to Pro before the January pilot (free projects pause when idle).
- No environment variables are needed yet.
