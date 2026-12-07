# Finding the ROI in AI: acceptance spec

Status on December 5, 2026. Prototype: Version 13 of the Claude artifact. The runnable suite is `roi.acceptance.test.js` (16 tests, all passing against Version 13). The live build passes this suite before it ships.

Run it: `node --test roi.acceptance.test.js`. Point it at a live site with `ROI_URL=https://...`.

## Formats (set December 5, 2026)

One simulation, four formats. The suite below covers format 1. Formats 3 and 4 reuse it and add their own tests.

| # | Format | Who runs it | What the app does |
| --- | --- | --- | --- |
| 1 | Standalone, top-of-funnel lead generation | The executive, solo | The whole experience, ending in the map and the offer to run it tailored for their team. |
| 2 | Monthly course, likely a version of "Intro to the Hyperadaptive Model" | Hyperadaptive | To be defined. |
| 3 | Tailored run for one team | Hyperadaptive, paid | The offer at the end of format 1. |
| 4 | Partner session, 45 minutes | A partner | Executives take the app solo, then join a facilitated listening session and talk through their next steps. |

Tests to add for format 4: a session code groups the solo runs, the facilitator sees every map and first move side by side, and nobody sees another executive's typed answers before the session.

## Passing today (the prototype is the reference)

| ID | The experience must | 
| --- | --- |
| A1 | Reach the map on every path (executive, one level down, typed answers) with no page errors. |
| A2 | Open with a Start button and the book block, and list no barriers on that screen. |
| A3 | Say "barriers" everywhere. |
| A4 | At executive level, surface at least two barriers. The aha is that it is never a single barrier. |
| A5 | Keep the board countdown moving forward only. |
| B1 | Tell the PC story as one story ("In the 1990s, we put a PC on everybody's desk..."), then "And now", then "What's missing". |
| B2 | Show the Hyperadaptive Model graphic with its CC BY 4.0 credit when the model is introduced. |
| B3 | Introduce four support structures, one screen each, in model order (AI Councils, AI Leads, AI Activation Hubs, AI Knowledge Engine), each compared with what most companies have now, each ending with "Where is your company on this today?" |
| B4 | Tell the board story: what got held up, what got in the way, what changes. Close with the "simple but not easy" summary, then ask for a first move. |
| B5 | Ask "Who should we send your map to?" |
| C1 | One level down: show the workflow as five connected step cards. A held idea reads "This one hit a snag." |
| D1 | Map: "where to start" is the first structure, in model order, that clears a barrier they hit and that they said they lack. |
| D2 | Map: carry the board line, the support system row and the CC BY credit. Name no client (Greenfield, GE Appliances, Keypath). |
| D3 | Put a typed answer on the map. |
| E1 | Voice reads the whole screen as conversation, including the "Here's what changes" script on the board story. |
| F1 | No sideways scroll at phone width. The 850px side panel gets the desktop layout. |

## To write before the live build (red first)

**G. Answer sorting (golden set).** Melissa validated 51 answers on December 5 (`golden.json`, tests in `golden.test.js`). Nine of them carry no barrier. Baseline, the prototype's keyword fallback: 35% exact match, 0 of 5 tests passing. Live Claude sorting has never run.
- G1 Match her labels exactly on at least 85% of answers.
- G2 Give no barrier to an answer she left unticked.
- G3 Never return nothing for an answer she labeled.
- G4 Invoice approvals are process, never governance.
- G5 Ask one follow-up when the answer could be any barrier ("We want everyone ten percent more productive").

**H. Invite-only pilot and referrals.** The gate sits on the standalone (format 1). Pilot in January, invite-only. Everyone who completes it can send it to two people. Written as todo tests in the suite.
- H1 A visitor without a valid invite code sees a waitlist screen and cannot start.
- H2 A valid code starts the run, and the code is spent after one completed run.
- H3 Finishing the map issues exactly two new invite codes, tied to the person who finished.
- H4 The map screen no longer shows an invite panel (removed on Melissa's instruction, Dec 6). Invites go out from the email screen (K3).
- H5 The map screen offers a share card for social that carries no company answers.
- H6 Every run records who invited whom, so the chain is visible.
- H7 An invite expires 14 days after it is issued. An expired link shows the waitlist screen.
- H8 The invitee sees who invited them ("Dana invited you"), and only when the inviter said yes (since Dec 6: by sending invites from the email screen, which names them).

Partner attribution (added on Melissa's instruction, December 6, 2026). A lead who comes in on a partner's code belongs to that partner; the tag follows one referral hop, then stops.
- H9 Batch issue creates exactly N unspent codes tagged with the partner and session label, at hop 0, expiring in 14 days.
- H10 Batch issue is refused without the admin credential, for an unknown partner, and for a count outside 1 to 12.
- H11 A run started on a tagged code writes source_partner to the lead row.
- H12 Finishing on a hop-0 code issues two codes with the same partner at hop 1.
- H13 Finishing on a hop-1 code issues two ordinary codes, and that finisher's lead row still carries the partner.
- H14 A batch code shows no "invited you" line.
- H15 No partner slug, partner name or session label appears in any participant-facing text, the map, the map email or the share card.
- H16 Regression: H1 to H8 pass unchanged for ordinary codes.

**I. Capture and delivery.**
- I1 The name, organization and email reach the lead store with the barriers hit and the first move.
- I2 The map arrives by email within one minute and matches the on-screen map.
- I3 The booking button opens the real calendar.

**J. Voice on the live site.**
- J1 Every screen speaks within one second of appearing.
- J2 "Voice off" stops speech at once and stays off for the run.
- J3 The mic turns speech into text in the answer box.

Melissa's tweak round (Dec 6, 2026):
- K1 Back returns to the screen before, on every screen, and the run carries on.
- K2 Every tick-box screen offers "None of the above", and it clears the others.
- K3 The email screen can send the simulation to two people, and the map still shows.
- K4 The map downloads as a branded PDF, and "What clears it" links to the offering.
- K5 The model can be downloaded with its CC BY credit, and progress shows through the diagnostic.

Admin panel (Dec 6, 2026):
- L1 Without the password, /admin shows only the sign-in, and the admin lists refuse.
- L2 A wrong password shows an error and the page stays locked.
- L3 Signed in, issuing codes shows the new links, and the list shows them unused with the note.
- L4 A finished run shows in leads, with who invited them.
- L5 The admin secret never reaches the browser; the sign-in cookie is httpOnly; signing out locks the page.
- L6 Five wrong passwords in 15 minutes lock that visitor out (rules test).

Admin accounts (Dec 7, 2026; Melissa chose own logins, managed in the panel):
- M1 A reset email goes only to that admin's own address, with one link that lasts 30 minutes; at most three an hour per address. An address that is not an admin gets nothing. The owner (ADMIN_EMAIL) is an admin from the start.
- M2 A link works once and dies after its time; a made-up link is refused.
- M3 The password is at least 12 characters, typed twice, stored hashed.
- M4 Each admin signs in with their own email and password; ADMIN_SECRET still does; a reset ends only that admin's older sessions.
- M5 The reset page shows why a link is refused; the sign-in offers "Forgot password?"; the admin list refuses without sign-in.
- M6 Adding an admin emails them, and only them, a 72-hour link to set their password; the same address twice is refused.
- M7 Removing an admin ends their sessions and sign-in; nobody removes themselves, the owner, or the last admin.
- M8 Codes and partner batches record which admin issued them.

## Open decisions that change the tests
- Voice provider for the live site.
- Map before or after the email ask.
- Facilitated session view: in or out for launch.
