# STATE: where the build is

Read this at the start of every session. Update it before you finish.

## December 11, 2026: spoken answers read as well as canned ones (branch claude/project-thread-xxlngg, PR open, NOT merged)
- Melissa held launch: canned picks read well, spoken answers feel weak. Diagnosis on 32 messy answers through production: barriers 27/32 right, but nothing after the quote used their words, wins went uncredited (2/7), and "Badly." slipped through as nothing in the way.
- Melissa chose "Add written reflections too" (Dec 11): R4 exception and R3 note in CLAUDE.md.
- POST /api/read (src/server/sorter/read.mjs): substance flag, verbatim gist, verbatim phrase per barrier (server drops anything not in their answer), model-written reflection checked against content-bans.json + no dashes/links/questions, 220 chars. Retry once, then the empty read and the old screen. Rate bucket "read". Sorter prompt untouched (golden cannot move).
- Screen: reflection heads the credit beat when there is credit; with no credit there is no extra beat, and it heads the confirm screen with "Here's where it can still catch." under it (keeps acceptance K1/K2's screen order). Short quote under it (tap for the whole answer); proposed boxes show their words in quotes (Partway still wins); no barriers + no substance asks SAY_MORE (DRAFT copy), twice gives the three typical answers; "Three weeks later" echoes the gist; G.stalls keeps the whole answer.
- Credit prompt: measured results, spreading playbooks, owned/tracked goals now count; champions with no time and a vendor-pitch council do not.
- Tests: rules RD1 to RD9 (read.test.js), RS1 to RS7 (read-screen.test.js), written with the code, not before it. Existing sorter-screen, credit, sorter, lint and bundle tests unchanged and passing.
- First preview CI (c75cc09): rules 197/197, golden 47/51 (92%), fresh 18/20 barriers, non-answers 2/2, wins 3/3, 0 broken reads. Acceptance K1/K2 failed (extra beat), J1 missed 1 s by 23 ms.
- tests/freeform/: tuned.json (32, fixes tuned on these) and fresh.json (20, written before any fix ran). Labels are Claude's. CI prints the scorecard on previews only (non-blocking).

## December 10, 2026: demo link (branch claude/demo-link, PR open, NOT merged)
- Melissa asked for one link she can use again and again to demo the run, map email included (Dec 10).
- invites.demo: a demo code is reusable, never expires, works in production, skips the $75, issues no invites, never counts toward the first 25 (issueCodes drops first25/pay_exempt when demo is ticked). Retire one from the admin Codes tab (POST /api/admin/demo): it stops working and shows as used.
- leads.demo: a demo run's lead is marked, hidden with test data in the admin Leads tab, skipped by the 45-day re-run, and never counts as someone's latest run. The map email (with PDF) still sends.
- Email screen hides the "send it to up to two people" box on a demo run (no invites to give). No new copy; no on-screen "demo" label.
- Migration 20261210000001_demo.sql (two columns + complete_run skips the spend for demo codes): NOT APPLIED, waiting on Melissa. Apply before merging.
- Tests D1 to D7 in tests/rules/demo.test.js. Rules 170/172 locally; the 2 failures (admin M5 and admin lists, login 500 without Supabase) fail the same way on main in this container.

## December 10, 2026: credit first, then the catch (branch claude/project-thread-d55a3q, PR open, NOT merged)
- Melissa chose option B (credit, then the catch) and "Started, not finished" for overlap. Options page: https://claude.ai/artifact/7dRb2XkUeCFUuiCdpfQzLk
- She asked for a brevity sweep, then reversed it: "I was wrong about the brevity. Leave the originals." No copy cuts applied.
- POST /api/credit (src/server/sorter/credit.mjs): a separate model call, same R3 rules (fixed barrier keys only, validated, retried once, else { working: [] } and the screen skips the beat). The barrier sorter prompt is untouched, so golden cannot move. Rate bucket "credit".
- Screen: beat 1 shows their words as the headline and "What's working" with one fixed line per credited barrier ("<Barrier>: started" when it is also proposed as a barrier). Beat 2: "Here's where it can still catch.", their words quoted small, only the proposed barriers showing (others behind "Something else in the way?"), "Partway: ..." under a barrier that is both, "That's it".
- DRAFT copy (WIN, PART and labels in public/roi/engine.js) awaiting Melissa's OK (R4). Voice: these lines are spoken live with their words, not pre-recorded.
- Tests: tests/rules/credit.test.js C1 to C5; tests/rules/sorter-screen.test.js C6 to C9 added, no existing assertion changed; acceptance walker presses "Something else in the way?" before tagging boxes.
- PR 6 (merged Dec 10): smaller barrier name on "Three weeks later".
- engine.js and roi.css say GENERATED but are edited directly since Dec 6; re-running scripts/extract-prototype.mjs would wipe later work.

## December 8, 2026: $75 checkout and journey fixes (branch claude/checkout-journey, PR open, NOT merged)
- Plan and copy approved by Melissa in the "Add $75 checkout and fix journey gaps" thread ("otherwise good to go"); she asked for a real board-ready slide and the debrief rename.
- Landing: her hero copy (6% reworded to "seeing significant bottom-line results" to match McKinsey's "AI high performers"; source note: McKinsey, The State of AI 2026), "What you get" value stack, 30-minute debrief with Melissa and Liza, 15 minutes.
- Run: "Take 15 minutes." Checkout screen between a working code and the opening. End screen: one "Book your 30-minute debrief" button; the 40-minute team pitch is gone; share, then "Explore Hyperadaptive programs" below.
- Emails (src/server/emails/core.mjs): request confirmation, approval with code, branded map email with the PDF attached (P.S. names the real last day), 45-day re-run, payment notice to the owners (with the Substack comp to do by hand). Peer invite email says 15 minutes and the real last day.
- PDF: page 1 is a 16:9 board slide (board line, held up / barrier / change rows, their first move).
- Payments: /api/checkout, /api/checkout/confirm, /api/stripe/webhook (signature checked by hand, no SDK). Price by lookup key roi_exec_map_75 (scripts/stripe-setup.mjs). Off until STRIPE_SECRET_KEY is set.
- Admin: Invite requests tab has Approve (+ "No payment" tick); Codes tab has the "No payment (partner or comp)" tick and a Payment column with a toggle.
- Re-run: vercel.json cron daily 16:00 UTC -> /api/cron/rerun (CRON_SECRET; production only; links to map.hyperadaptive.solutions).
- Migrations NOT APPLIED, waiting on Melissa: 20261208000001_payments.sql (marks every existing code pay_exempt), then 20261208000002_rerun.sql. Apply both before merging.
- Cal.com event roi-map renamed "Debrief: Finding the ROI in AI" (Dec 8). Liza is not a host on it yet.
- Stripe product NOT created: the Stripe connector can't write (needs a reconnect with write access). scripts/stripe-setup.mjs creates it from a key.
- Tests: rules 165/165 locally (new: checkout, requests, rerun; updated: leads, invite-email, landing, gate-screen). Test ports de-duplicated (voice and landing both used 3111).

## December 7, 2026: landing page (PR 1, merged by Melissa 18:23Z; LIVE at map.hyperadaptive.solutions, checked 18:35Z)
- No working code now shows a landing page in place of the bare waitlist: headline, sample map (barrier names blurred), invite-code box, "Why it's invite only", Request an invite form, counter in the header. Copy approved by Melissa in the landing-page thread (preview artifact Gv46fmVZ1Z6xjomF5mAfxF). Markup lives in public/roi/engine.js (LD_HTML, waitlist()); styles in src/roi/landing.css, all scoped to #landing / #ld-*.
- Code expiry (R5, changed on Melissa's instruction Dec 7): the later of 14 days and end of January 9, 2027 Mountain (2027-01-10T07:00Z). Acceptance H3 and H9 updated to that rule; rules tests use T0 after the floor, so unchanged.
- Request form: waitlist rows now hold first_name, last_name, role, leads_ai, roi_owner, why, via. POST /api/waitlist still accepts the old {email} body. Each request emails the ADMIN_EMAIL owners (best effort, reply-to the requester).
- Counter: GET /api/invites-left = 25 minus codes tagged first25 at issue ({left, open}; open false after Dec 18 Mountain; {left:null} on error and the number hides). Admin Codes tab has a "First 25" tick box (off by default) and shows how many are left; new Invite requests tab (GET /api/admin/requests).
- Migrations 20261207000003_landing.sql (waitlist columns, invites.first25) and 20261207000004_expiry_floor.sql (the invites expiry check now allows the Jan 9 floor; the old one forced exactly 14 days and made every issue 500) APPLIED Dec 7 on her "Can we deploy?".
- Tests LP1 to LP12 in tests/rules/landing.test.js. Rules suite 130/131; the one failure is the pre-existing required-env "live list" test, which fails the same way on main in this container.
- Not done: voice does not speak the landing page; tests LP6 to LP8 mock the counter route, so they don't depend on the date.

## December 7, 2026: own admin logins (branch claude/project-thread-1itj41; Melissa chose "Own logins, managed in the panel")
- Several admins, each with their own email and password (table admins; admin_resets now per admin with purpose reset|invite). Migration 20261207000002_admins.sql drops the empty single-row admin_password and adds invites.issued_by.
- ADMIN_EMAIL = owner address(es), comma-separated allowed. An owner's account is created at their first "Forgot password?". Owners can't be removed in the panel; nobody removes themselves or the last admin.
- Admins tab: add (name + email; emails them a 72-hour set-password link), remove (ends their sessions at once). Codes and partner batches record issued_by (the admin's email; null for ADMIN_SECRET or scripts).
- Sign-in: email + password; blank email + ADMIN_SECRET still works (CI, scripts). Cookie carries {admin id, version}; a reset or removal raises the version. adminOf(req) in src/server/http.ts gives who is calling.
- Tests M1 to M8 in tests/rules/admin-reset.test.js; admin.test.js token and L6 tests updated to the new API (spec changed on her choice; assertions on behavior unchanged).

## December 7, 2026: admin password reset (superseded the same day by own logins above)
- Melissa's own admin password (scrypt hash in admin_password, one row) set through "Forgot password?": POST /api/admin/forgot emails a one-time link to ADMIN_EMAIL only (3 an hour); /admin/reset sets the password (12+ characters, typed twice). Links: SHA-256 of a random token in admin_resets, 30 minutes, one use (use_admin_reset). Migration 20261207000001_admin_password.sql APPLIED.
- Setting a password raises its version; the admin cookie carries the version, so every older session ends. isAdmin is now async (reads the version).
- ADMIN_SECRET still signs in (scripts, CI). ADMIN_EMAIL is not build-required: without it, Forgot sends nothing.
- Tests M1 to M5 (tests/rules/admin-reset.test.js; M5 also in acceptance, which never clicks Forgot so CI never emails Melissa).

## December 6, 2026 (night): admin panel (branch claude/project-thread-1itj41)
- /admin: sign in with ADMIN_SECRET (POST /api/admin/login), 8-hour httpOnly SameSite=Strict cookie signed with SESSION_SECRET + ADMIN_SECRET; 5 wrong tries in 15 minutes lock that visitor (rate_events bucket admin-login). isAdmin accepts the header or the cookie.
- Codes tab: issue 1 to 50 with a note (new column invites.note, migration 20261206000005_invite_note.sql APPLIED to Supabase), copy links, CSV; list of the newest 500 codes with status, note, from, used by, partner (GET /api/admin/codes).
- Partners tab: add a partner, issue a session batch (existing routes). Leads tab: newest 500 with invited-by, search, CSV (GET /api/admin/leads with no email).
- "Hide test data" (on by default) hides dev codes, notes starting "ci" (the test driver now tags its codes), ci-* partners, example.com and resend.dev emails.
- Tests: L1 to L5 (acceptance), L6 lockout + token + CSV formula guard (tests/rules/admin.test.js). Labels are Claude's draft (internal page).

## December 6, 2026 (late): voice speed on production (branch claude/project-thread-1itj41)
- Production J1 missed 1 s twice. Logs showed the cost was the storage lookup plus spend check (270 to 960 ms per line, functions in pdx1/cle1, storage in us-west-2).
- Fix: an in-memory index of recorded keys (refreshed every 5 min). A recorded line now 303-redirects to GET /api/voice/<voice>/<model>/<sha256>.mp3, cached at the edge for a year (content-addressed, so it never goes stale); no spend check for recordings. A live line skips the storage lookup and keeps the spend check before ElevenLabs.

## December 6, 2026 (evening): Melissa's tweak round (merged to main on Melissa's "merge", 20:52Z; map invite panel removed on her instruction, H4 rewritten)
- Live voice lines on `eleven_v4_turbo` (Flash stays as the fallback).
- Her copy changes; Back on every screen (replays the run silently, sorter results cached); "Step i of n" progress from the model screen to the email screen; "None of the above" on every tick-box screen (its own row, not a barrier box); model PDF download with CC BY credit (public/downloads).
- First move: a select box, then "Why X first?" in their words. Map shows "X: their words".
- Ending: email + optional "send it to up to two people" (POST /api/invite/send, emails the person's own codes, names the sender), then the map, with offering links in "What clears it", a branded PDF (POST /api/map/pdf, pdfkit, Aileron TTF in src/server/map/assets), and share buttons (LinkedIn, X, email, copy) on the map page.
- Tests: K1 to K5 (acceptance) and tests/rules/invite-email.test.js. Rules 93/93 locally.
- Draft copy awaiting Melissa: detour note, "Why X first?", invite checkbox and labels, invite email, "Download your map (PDF)", placement of "The people in the room...". Knowledge Engine has no offering link yet.

## December 6, 2026: partner attribution on invite codes (MERGED to main f051b01 on Melissa's "merge", 18:19Z; production dpl_6oYNvNyfVPBacuNQjBi2BXSaDJeS READY; production CI rules 78/78, acceptance 33 pass 0 fail)
- Melissa's R5 addition. H9 to H16 written first: red on the main build (acceptance H9 to H15 0 of 7; rules 9 failing), green after.
- Migration `20261206000003_partners.sql`, APPLIED to Supabase vqcgvxhsrtrnhlnydbnn on Dec 6: `partners` table (no rows), invites.source_partner/partner_hop/session_label (check: all null, or a partner at hop 0 or 1), leads.source_partner, `complete_run` now writes the three fields. Backward compatible: old code passes no fields, gets nulls. DEVD9U untouched (untagged).
- Routes (admin secret): POST /api/admin/partners {slug,name}; POST /api/admin/partner-batch {partner,session,count 1-12} returns codes and links; GET /api/admin/invites?code=. /api/lead writes source_partner from the run's code. No screen change.
- `npm run batch` (scripts/issue-batch.mjs) calls those routes from a laptop: needs .env.local with ADMIN_SECRET, ROI_BASE, and VERCEL_BYPASS while Vercel Authentication is on.
- Hop-1 codes keep the session label as well as the partner (spec silent; Claude's call, easy to drop).
- Local (memory store): rules 78/78, acceptance 32 pass, I2 skipped (production only), I3 fails only because this sandbox cannot reach cal.com. Route table: two new admin routes; `/` unchanged at 1.98 kB / 105 kB.
- Test partners are `ci-…` rows created by CI on every deploy: add `partners where slug like 'ci-%'` (and their invites/leads) to the pre-pilot wipe. First real partners: not named yet.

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

## December 6, 2026 (afternoon): developer code and spend limits (branch, f70a911)
- Developer code DEVD9U: invites.dev, never spent, refused in production. Keep it through the pilot wipe unless Melissa says otherwise.
- Spend limits (Melissa's order: limits, then voice, then admin page): /api/sort answers only inside a run (401 no_session; admin header for golden), 40 per run per day, 200 per visitor per hour, 3000 per day for the app, over a limit = "fallback". Map email: 500 per day (lead kept, email_error daily_cap). Waitlist: 5 per visitor per hour (silent yes). rate_events applied.
- CI on f70a911: rules 68/68, acceptance 27/27 (I2 green with RESEND_READ_KEY), golden 46/51 (90%) 5/5. rate_events shows run, visitor and all keys counted on the preview.
- Phase 5 voice (branch claude/project-thread-1itj41): Melissa's clone KuFcUre8cJvblz9CHKun, see docs/voice.md. public/roi/voice.js (loaded before engine.js), POST /api/tts (recorded line from Storage bucket voice, else live Flash, capped), POST /api/admin/voice/record, scripts/record-voice.mjs (CI, previews). Rules tests/rules/voice.test.js (13). J1, J2, J3 written first. Mic = browser dictation (Melissa Dec 6). EMAIL_DAILY_CAP=1000 in production (Resend paid, Dec 6). Key limit raised to 50,000 by Melissa. 60 fixed lines recorded (eleven_v4). Preview CI green at e3c977f: rules 85/85, acceptance 29 pass + I2 skipped (preview), J1-J3 green, golden 92%. Live lines: first byte ~0.6 s server-side; recorded ~0.3 s. Awaiting Melissa's review and "merge". ELEVENLABS_API_KEY set in Vercel by Melissa; not a build requirement (silent text without it).

## December 6, 2026 (later): phase 4 with Melissa's copy (branch, 02c9063)
- RESEND_API_KEY set (sending-only, Preview+Production); MAP_REPLY_TO set (Production only).
- Her email copy, booking cal.com/melissa.m.reeve/roi-map (name+email prefill), program links from hyperadaptive.solutions/programs on the map.
- CI on a792847: rules 59/59, acceptance 26/27, golden 45/51 (88%) 5/5. I2 failed only because the sending-only key cannot read status; I2 now reads Resend with GitHub secret RESEND_READ_KEY (CI only, pending Melissa). /api/admin/email removed. Delivery confirmed by hand in Resend.
- Open: line for the email when no first move was typed; "Private cohort" label; merge on her word.

## December 6, 2026: merge, copy, phase 4 (branch claude/project-thread-1itj41)
- Melissa said "Merge": phases 2, 3 and Carol's fixes on main at ab43a00, production READY (still behind Vercel Authentication).
- Copy for waitlist, invite panel, name question, share card: drafted in her voice, approved ("ship it"), built in at 759abcd.
- Phase 4 at 422c669: I1 to I3 written first (I3 red on the old build). Leads table applied to Supabase. /api/lead stores one lead per run and sends the map email through Resend from map@notification.hyperadaptive.solutions; never to example.com and other dead domains. Booking button: cal.com/melissa.m.reeve/30min, prefilled (pending her card answer). Phase-4 copy is Claude's draft (email opening, button, map note), awaiting her check.
- Local: rules 57/57; acceptance 25/27 against a local build with memory store (I2 needs real Resend; I3 needs cal.com, blocked from this sandbox).
- BLOCKED: preview build fails until RESEND_API_KEY is set in Vercel (Preview and Production). Optional MAP_REPLY_TO.

## December 6, 2026: fixes from Carol's walkthrough (ed37591, branch only)
- Two-barrier headline names both; Back to the leadership table button; picked station keeps white on hover; clock pulses red at 5 days or fewer; idea screen asks per team; strategy question, finance line and AI-native sentence reworded (wording chosen by Claude, awaiting Melissa's check).
- CI on preview: rules 51/51, acceptance 24/24, golden 46/51 (90%) 5/5. Golden fell from 94% because the strategy question text changed.
- Not verified: the 5-day pulse (no test, not screenshotted). "We don't have one yet" unchanged pending Melissa.
- Screenshots: /mnt/project-files/carol-fixes/.

## December 5, 2026: phase 3 invite gate (branch claude/project-thread-1itj41 from 1aa7428; built locally, NOT deployed)
- Phase 2 for merge is acb18ac. Phase 3 commits sit on top of it on the same branch.
- Built: invite core (`src/server/invites/`), Supabase schema (`supabase/migrations/20261205000001_invite_gate.sql`, not applied yet), routes /api/invite/{start,redeem,consent}, /api/waitlist, /api/admin/invites, /api/admin/people/[id], signed run cookie (`src/server/session.ts`), gate on the screen (patches 3 to 6 in `scripts/extract-prototype.mjs`).
- Local, in-memory store (INVITE_STORE=memory): rules 50/50, acceptance 24/24 (H1 to H8 included). Not yet run against Supabase or the preview.
- Supabase project AI-Barriers (ref vqcgvxhsrtrnhlnydbnn, us-west-2). Migration `20261205000001_invite_gate.sql` applied through the Supabase connector on December 5; service_role can use the tables and complete_run, anon cannot.
- Melissa set SUPABASE_URL, SUPABASE_SECRET_KEY, SESSION_SECRET, ADMIN_SECRET in Vercel (Production and Preview) and ADMIN_SECRET in GitHub, December 5.
- terrain-read's code alphabet still contains "0" despite its comment; this repo drops it (R5).
- TODO: copy on the waitlist, invite panel, name question, share card. The prototype's "Prototype: nothing is sent or stored yet" lines are still on screen (Melissa's copy; phase 4).
- Guess limit on /api/invite/start: 20 refused codes per visitor (keyed hash of IP) per 15 minutes (migration 20261205000002, applied).
- Melissa chose (Dec 5): previews and production share one database; WIPE TEST ROWS BEFORE THE PILOT (people/invites/runs/start_failures/waitlist with example.com emails or created by CI).
- Deferred: switching Vercel production protection to Standard (at launch).

## December 5, 2026: phase 2 answer sorter (branch claude/project-thread-1itj41; golden green on the preview, awaiting Melissa's review)
- `POST /api/sort` (`src/app/api/sort/route.ts`) -> `src/server/sorter/core.mjs` (prompt, validation, one retry, fallback) -> `src/server/sorter/model.ts` (Anthropic SDK, structured output). Model `claude-opus-5-5` at `low` effort by default; `SORTER_MODEL` / `SORTER_EFFORT` flip it without a deploy.
- Barrier copy for the prompt is read out of v13 into `src/server/sorter/content.generated.mjs` by `extract-prototype.mjs`, so screen and prompt cannot disagree. No golden row is in the prompt (rule test checks).
- `extract-prototype.mjs` now patches v13's script in the open: `classify` asks `/api/sort`, always shows the confirm screen with picks pre-ticked (R2), asks Melissa's follow-up once ("Picture one person trying to get there. What stops them?", chosen Dec 5), and falls back to the topic's three typical answers (R3). The keyword table is removed.
- `ANTHROPIC_API_KEY` is now required at build (`scripts/lib/required-env.json`). The required-env test that said "no variables in phase 0" was updated to match, on purpose.
- Tests: `npm test` 31 pass (sorter core 10, sorter screen 6, plus phase 0). Acceptance 16 pass locally (typed answers take the fallback path without a real key).
- Golden runs in GitHub against the deploy's `/api/sort` (`tests/golden/live-sorter.js`), with misses posted as annotations by `tests/golden/report.js`.
- Behaviour to confirm with Melissa: "I don't know" or "handled" on the follow-up screen records no barrier for that topic.

- Preview run for eadc0a6 (GitHub check run 145825637682): rules 31/31, acceptance 16 pass / 8 todo, golden 2 of 5 (G4, G5 pass; G1 33% exact, G2 1 unticked answer given a barrier, G3 6 labeled answers got nothing). Model claude-opus-5-5, effort low, 0 fallbacks.
- Main miss patterns: "ask" on 14 short answers (mostly AI strategy), and one barrier where Melissa ticked two. Not tuned: waiting on Melissa's choice of how to improve without fitting the prompt to the golden rows.
- Acceptance walker now waits (up to 30 s) on screens with nothing to press, which is what the screen shows during the sort call. Assertions unchanged.

- Melissa chose "I tune from the misses". Four prompt rounds of general rules (no golden rows): 57%, 63%, 80%, then 92% on daef647 with all of G1 to G5 green. The score is partly self-graded because the rules were written after reading the misses.

## Earlier note: phase 2 plan
- Found in the port: with a model, `classify` applies its read with no confirm step (breaks R2); without one it pre-ticks by keyword (breaks R3). Two other model uses on the one-level-down path are out of phase 2 scope unless Melissa says otherwise.
- Acceptance workflow did not start on the 2338121 deploy (no Actions run on the commit). Asked Melissa to check the Actions tab.

## Environment
- Vercel: project ai-barriers. Vercel Authentication on ALL deployments until phase 3 (switch back to Standard then). Previews Protection Bypass for Automation for tests. Production not password protected; the invite gate is the protection.
- Supabase: not needed until phase 3. Move to Pro before the January pilot (free projects pause when idle).
- No environment variables are needed yet.
