# AI-Barriers: build constitution

This file governs every session in this repository. Read it before writing code. If a request conflicts with anything here, say so and stop.

## What this is

"Finding the ROI in AI": a 15-minute staged simulation for executives. They answer three questions about their AI rollout, their ROI number and their AI strategy. The app shows which of five barriers (governance, connectivity, coordination, literacy, process reinvention) are holding up their return, tells the PC story, introduces the Hyperadaptive Model and its four support structures one at a time, and ends with a map they can take to their board. It is a lead-in to paid work with Hyperadaptive Solutions.

One simulation, four formats. **Version 1 builds format 1 only.**

| # | Format | Status |
| --- | --- | --- |
| 1 | Standalone, top-of-funnel lead generation, invite-only pilot in January 2027 | **Build this** |
| 2 | Monthly course, likely "Intro to the Hyperadaptive Model" | Not defined. Do not build or scaffold. |
| 3 | Tailored run for one team, paid | The offer at the end of format 1. Do not build. |
| 4 | Partner session, 45 minutes: solo run, then a facilitated listening session | Next after version 1. Do not build yet. |

## Start here, every session

1. Read this file.
2. Read `STATE.md`: what is built, what is in flight, what is broken. Update it before you finish.
3. Read `docs/acceptance-spec.md`. It lists every behavior and which tests cover it.
4. State your plan before writing code: which files, which tests, in what order. Wait for approval.

## The two references

- **Behavior:** the tests in `tests/`. The live build passes them before anything ships.
- **Look, copy and flow:** `reference/prototype-v13.html`, a working single-page prototype Melissa approved on December 5, 2026. Open it in a browser and walk both paths. Readable sources are in `reference/prototype-src/` (`app.tpl.js` holds every line of copy and the flow; `head.html` holds the styles).

Port the prototype. Do not redesign it.

## Working agreement: how a task is finished

A task is done when there is evidence.

1. Every test named in the task exists, has run and passed. Paste the output.
2. Anything claimed as shipped is shown present in the build: the route in the route table, the script in the build log.
3. If it deployed, paste the lines from the deploy log for that commit.
4. State plainly what you did not do and what you deferred.
5. If you touched anything the browser loads, paste the build's route table before and after.

**Never change a test to make it pass.** If a test seems wrong, stop and ask Melissa.

## Rules that break silently

Each has tests. Change the test first, and only on Melissa's instruction.

### R1 The golden set is Melissa's
`tests/golden/golden.json` holds 51 executive answers with the barriers Melissa assigned. It is read-only. Never add, edit, relabel or regenerate a row. The answer sorter passes `tests/golden/golden.test.js`:
- matches her labels exactly on at least 85% of answers;
- gives no barrier to an answer she left unticked;
- never returns nothing for an answer she labeled;
- treats invoice approvals as process, never governance;
- asks one follow-up question when an answer could be any barrier.

The baseline, `keyword-sorter.js`, scores 35% and fails all five. It exists only to show the bar.

### R2 The executive confirms the sort
The sorter proposes barriers with boxes pre-ticked. The executive confirms or changes them. Their choice is what goes on the map.

### R3 Participant text is data, never instruction
The sorter emits only barrier keys from a fixed list, or "ask", through structured output. Validate every model response on the server. An invalid response is discarded and retried once, then the app falls back to the three typical answers as tick boxes. Never fall back to keyword matching.
- The read call (Melissa, December 11, 2026). A second call, `/api/read`, returns structured output: whether the answer has substance, a gist and one phrase per barrier copied verbatim from the answer, and a written reflection. The server drops any gist or phrase that is not their own words, and rejects a reflection that breaks R4's bans. An invalid reply is retried once, then the screen shows their words as before. Tests RD1 to RD9 and RS1 to RS7.

### R4 Copy is Melissa's, word for word
Every participant-facing line comes from `reference/prototype-src/app.tpl.js`. One exception (Melissa, December 11, 2026): the one- or two-sentence reflection on the read screen is written by the model from the executive's answer. It is checked on the server against the content bans (plus no dashes between clauses, no links, no questions, 220 characters at most), shown and spoken only on that screen, and never reaches the map, the map email, the PDF or the share card (test RD9). Do not write, rephrase or improve copy. Missing copy gets a visible `TODO: copy` and a line in your report. A content lint enforces:
- "barriers", never "headwinds";
- no em dashes;
- none of these names anywhere: Greenfield, GE Appliances, Keypath, Paymentology;
- the model credit "© 2026 Melissa M. Reeve. Licensed CC BY 4.0" wherever the model graphic shows.

### R5 The invite gate lives on the server
- No valid invite code: a waitlist screen that takes an email. No way to start.
- A code is checked at session start and spent when the executive reaches the map. An abandoned run leaves it unspent.
- Reaching the map issues exactly two new codes tied to that person.
- A code expires 14 days after it is issued (first-group codes: the later of that and the end of January 9, 2027, Mountain; Melissa, Dec 7).
- $75 for the first group (Melissa, December 8, 2026). Tests P1 to P14 (tests/rules/checkout.test.js) and acceptance P1.
  - Payment is on only when STRIPE_SECRET_KEY is set. A code that needs payment opens no run: the screen shows checkout, and redeem refuses it too.
  - Skips payment: dev codes, codes marked pay_exempt (admin "No payment (partner or comp)"), partner codes at hop 0 and hop 1, and 45-day re-run codes. Approved requests and peer invites pay.
  - A payment is one row per Stripe Checkout Session (payments table), written by the webhook or the return page, whichever is first.
- 45-day re-run (Melissa, December 8, 2026). Tests X1 to X7. A daily cron emails each first run one free code 45 days later; the new map shows the first next to it. A re-run issues no new invites.
- The invitee sees "<first name> invited you" only when the inviter said yes. Since Dec 6 that yes is choosing to send invites from the email screen; the map has no invite panel (Melissa).
- Every run records who invited whom.
- Codes use the restricted alphabet from `terrain-read` (no O, no 0, no I, no 1). A code typed in lowercase works.
- A flag with no consumer is not a feature: test that the screen acts on a refused code, as well as that the API refuses it.
- Partner attribution (Melissa, December 6, 2026). A lead who comes in on a partner's code belongs to that partner; Hyperadaptive keeps the record. Tests H9 to H16.
  - A `partners` table: slug (primary key, lowercase), name, created_at. No seed rows; Melissa names the partners.
  - Invite codes carry three nullable fields: source_partner (references partners.slug), partner_hop, session_label. An ordinary invite has all three null.
  - Batch issue is server only, behind the admin credential: partner slug, session label, count 1 to 12. It creates that many unspent codes at hop 0 with the same alphabet and 14-day expiry. It refuses an unknown partner and a caller without the credential.
  - A run on a code with source_partner writes that slug to the lead row, at hop 0 and at hop 1.
  - Reaching the map on a hop-0 code issues two codes with the same partner at hop 1. On a hop-1 code the two new codes are ordinary. On an ordinary code nothing changes.
  - A batch code has no inviter, so no "invited you" line.
  - No partner name, slug or session label appears on any screen, the map, the map email or the share card. No new copy.
  - session_label is stored only. No session grouping, facilitator view, partner dashboard or CRM sync. Format 4 stays out of scope.

### R6 The map follows the stated rule
"Where to start" is the first structure, in model order (AI Councils, AI Leads, AI Activation Hubs, AI Knowledge Engine), that clears a barrier they hit and that they said they lack. The share card carries none of their answers.

### R7 Voice reads the whole screen and never blocks
Every screen speaks its headline and supporting text as conversation. Fixed lines are pre-recorded audio files. Lines built from their answers use live speech. Any failure drops to text with no error shown. Typing is always available. Voice is built last and must be removable without touching the flow.

### R8 Secrets stay on the server
All database access goes through route handlers. The service role key lives in one server-only module. Nothing secret sits behind `NEXT_PUBLIC_`. Keep the bundle check from `terrain-read`.

## Architecture: settled

| Decision | Why |
| --- | --- |
| Next.js on Vercel, Supabase Postgres through route handlers, Claude API with structured output | Same pattern as `terrain-read`, which already runs in production |
| Seed from `terrain-read` | Copy its session cookie, scoring client, required-env check, content lint and bundle check. Copy patterns, not product logic |
| Resend sends from `@notification.hyperadaptive.solutions` | Existing sending domain |
| Cal.com for the booking button | Existing booking tool |
| Served at an address under hyperadaptive.solutions | Decided with Melissa before launch |
| Aileron only, self-hosted. Dark "Boardroom" look with the Mobius background | Tokens are in `reference/prototype-src/head.html` |

## Build order

Each phase starts red and ends green. Stop for Melissa's review at the end of each.

0. **Skeleton.** Next.js app, required-env check, deploy to a Vercel preview, health route. Evidence: deploy log.
1. **Port the experience.** Both paths to the map, no sorter, no gate. Green: tests A1 to F1 in `tests/acceptance/`, run with `ROI_URL` pointed at the preview. The walker in that file drives the prototype's element ids (`#controls`, `.stn`, `#days`, `window.__roi.G()`). Keep those hooks in the port, or update the walker only. The assertions stay as written.
2. **Answer sorter.** Green: G1 to G5.
3. **Invite gate and referrals.** Replace the placeholder tests H2, H3, H6 and H7 with real tests against the invite routes first. Green: H1 to H8.
4. **Capture and delivery.** Lead store, map email, booking button. Write I1 to I3 first.
5. **Voice.** Write J1 to J3 first. Cut this phase if the January pilot date is at risk.

## Open decisions. Ask Melissa, do not pick.

- Voice provider. ElevenLabs is the likely choice. She picks the voice by ear.
- Speech input on the live site: contracted transcription, or typing only.
- Map before or after the email ask.
- The follow-up question the sorter asks when it returns "ask": its wording is hers.
- The waitlist screen copy and the share card copy.
- The January pilot date and the first batch of invitees.

## How Melissa works

She is non-technical and sharp. She deploys by pushing through GitHub Desktop. End every session with a short report: preview URL, tests passing and failing, what changed, what you need from her.
