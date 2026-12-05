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

## Environment
- No Vercel project, Supabase project or environment variables exist yet.
