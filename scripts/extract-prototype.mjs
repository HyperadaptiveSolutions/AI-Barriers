// npm run prototype:extract
//
// Phase 1 port. Splits reference/prototype-v13.html, the prototype Melissa
// approved on December 5, 2026, into the pieces a Next.js page can serve.
// It moves bytes. It never writes or edits copy (R4): the script, the markup
// and the styles come out exactly as they are in v13, except that each base64
// asset becomes a file under public/ and its data: URL becomes that file's path.
//
// Why v13 and not reference/prototype-src/: app.tpl.js has six placeholders that
// assemble.py fills from files that are not in this repo, and it still says
// "headwinds", which assemble.py swaps. v13 is the only complete approved source.
//
// Outputs (all generated; re-run this script rather than hand-editing them):
//   public/fonts/aileron-{300,400,600,800}.woff2
//   public/img/{mobius-dark.jpg, logo.png, book.webp, model.webp}
//   public/roi/engine.js     the prototype's script, verbatim
//   src/roi/roi.css          the prototype's styles
//   src/roi/markup.ts        the prototype's body markup, as a string
//   src/server/sorter/content.generated.mjs  Melissa's barrier names, meanings,
//                            "looks like" lines and the three questions, read
//                            out of the script so the sorter prompt and the
//                            screen can never disagree
//
// Phase 2 also PATCHES the script, in the open, below (PATCHES). Each patch
// names the exact v13 text it replaces, which must appear exactly once, so a
// change to v13 fails this script instead of silently skipping a patch.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const SRC = join(ROOT, "reference", "prototype-v13.html");
const html = readFileSync(SRC, "utf8");

const write = (rel, data) => {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, data);
};

const between = (s, open, close) => {
  const a = s.indexOf(open);
  const b = s.indexOf(close, a + open.length);
  if (a < 0 || b < 0) throw new Error(`could not find ${open}...${close} in v13`);
  return [s.slice(a + open.length, b), b + close.length];
};

const [cssRaw, afterStyle] = between(html, "<style>", "</style>");
const scriptAt = html.indexOf("<script>");
const markupRaw = html.slice(afterStyle, scriptAt);
const [js] = between(html.slice(scriptAt), "<script>", "</script>");
if (html.indexOf("<script>", scriptAt + 1) !== -1) throw new Error("v13 has more than one script; this port expects one");

// Each data: URL, in document order, and where it goes. The order is checked
// against the MIME type so a reordered v13 fails loudly instead of mislabeling.
const ASSETS = [
  { mime: "font/woff2", file: "fonts/aileron-300.woff2" },
  { mime: "font/woff2", file: "fonts/aileron-400.woff2" },
  { mime: "font/woff2", file: "fonts/aileron-600.woff2" },
  { mime: "font/woff2", file: "fonts/aileron-800.woff2" },
  { mime: "image/jpeg", file: "img/mobius-dark.jpg" },
  { mime: "image/png", file: "img/logo.png" },
  { mime: "image/webp", file: "img/book.webp" },
  { mime: "image/webp", file: "img/model.webp" }
];

let i = 0;
const DATA = /data:([a-z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)/g;
const swap = (text) =>
  text.replace(DATA, (_, mime, b64) => {
    const a = ASSETS[i++];
    if (!a) throw new Error(`v13 has more embedded assets than expected (${mime})`);
    if (a.mime !== mime) throw new Error(`asset ${i} is ${mime}, expected ${a.mime} for ${a.file}`);
    write(join("public", a.file), Buffer.from(b64, "base64"));
    return "/" + a.file;
  });

const css = swap(cssRaw);
const markup = swap(markupRaw);
if (i !== ASSETS.length) throw new Error(`expected ${ASSETS.length} embedded assets, found ${i}`);
if (DATA.test(js)) throw new Error("the script embeds an asset; this port does not expect that");

// The page the acceptance suite builds around v13 adds these three host rules
// (tests/acceptance/roi.acceptance.test.js). The approved look was judged with
// them, so the port keeps them.
const HOST = "/* Host rules the approved prototype ran with. */\nbody{margin:0}img{max-width:100%}[hidden]{display:none!important}\n";
// Carol's walkthrough fixes (Dec 5, approved by Melissa). Appended after v13's styles.
//  - A picked step stays white on hover (v13's :hover rule outranked .pick).
//  - The countdown pulses at 5 days or fewer, unless the visitor asked for less motion.
const FIXES_CSS = `
/* Fixes after Carol's walkthrough, Dec 5 2026 */
.stn.can.pick:hover { background: #fff; color: var(--deep); border-color: #fff; }
@keyframes roiUrgent { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
.clock.urgent b { color: var(--pink); animation: roiUrgent 1s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .clock.urgent b { animation: none; } }
/* Melissa's tweak round, Dec 6 */
.composer textarea::placeholder { font-size: .85rem; }
.prog { display: flex; align-items: center; gap: 12px; margin: 0 0 14px; font-size: .82rem; font-weight: 600; color: var(--soft); }
.prog .bar { flex: 1; max-width: 240px; height: 6px; border-radius: 3px; background: rgba(255,255,255,.2); overflow: hidden; } .prog .bar i { display: block; height: 100%; background: var(--cyan); transition: width .3s; }
.dl { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-top: 14px; } .dl .fine { font-size: .78rem; color: var(--soft); max-width: 34rem; }
.sel { width: 100%; font: inherit; font-size: 1.02rem; padding: 12px 14px; border-radius: 12px; border: 2px solid var(--act); background: #fff; color: var(--text); }
.fld1 { flex: none; }
.nonerow { display: flex; flex-direction: column; } .nonerow .btn.chk { width: 100%; }
.invbox { display: flex; gap: 10px; align-items: flex-start; margin: 14px 0 4px; line-height: 1.4; cursor: pointer; } .invbox input { width: 20px; height: 20px; margin-top: 2px; flex-shrink: 0; accent-color: var(--act); }
.invmore { display: flex; flex-direction: column; gap: 10px; margin: 6px 0 4px; } .ifld { display: flex; flex-direction: column; gap: 6px; }
.ifld input { font: inherit; font-size: 1rem; padding: 12px 14px; border-radius: 12px; border: 2px solid var(--act); background: #fff; color: var(--text); }
.map .bookp { margin-top: 14px; } .map a.book { display: inline-flex; }
.map .share .post { margin: 6px 0 10px; } .map .share .acts { flex-wrap: wrap; }
.map .q a { color: var(--act); font-weight: 600; }
`;
// The countdown label (Melissa approved, Dec 5).
const COUNTDOWN_OLD = "days until the board asks <br>what AI returned";
const COUNTDOWN_NEW = "days until the board asks: <br>what's the ROI on AI?";

// ---------- phase 2 patches (R2, R3) ----------
// classify(): v13 asked the artifact's model and applied its read with no
// confirm step when the model was there, and pre-ticked boxes by keyword when it
// was not. Both break the rules: the executive confirms (R2), and there is no
// keyword fallback (R3). The replacement asks our own /api/sort route, always
// shows the confirm screen with the sorter's picks pre-ticked, asks Melissa's
// one follow-up when the sorter says "ask", and falls back to the topic's three
// typical answers as tick boxes. Every screen string below already exists in
// v13, except the follow-up question, which Melissa chose on 2026-12-05.
const CLASSIFY_NEW = `async function sortVia(t, said) {
  const ck = t.id + "\\n" + said;
  if (SORTED.has(ck)) return SORTED.get(ck);
  const r = await sortVia0(t, said);
  SORTED.set(ck, r);
  return r;
}
async function sortVia0(t, said) {
  try {
    const res = await alive(fetch("/api/sort", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: t.id, answer: said.slice(0, 900) }) }));
    if (!res.ok) return { result: "fallback" };
    const d = await alive(res.json());
    if (d && d.result === "ask") return d;
    if (d && d.result === "barriers" && Array.isArray(d.barriers)) return { result: "barriers", barriers: uniq(d.barriers.filter(h => BKEYS.includes(h))) };
  } catch (e) {}
  return { result: "fallback" };
}
const FOLLOW_UP = "Picture one person trying to get there. What stops them?";
async function classify(t, said) {
  caption(t.name, "\u2026", [], "", true);
  let r = await sortVia(t, said);
  if (r.result === "ask") {
    caption(t.name, FOLLOW_UP, [], "You said: " + said);
    const more = await topicAsk(t);
    if (more.kind === "picks") return uniq(more.picks.flatMap(i => t.opts[i][1]));
    if (more.kind !== "typed") return [];
    said = said + " " + more.text;
    caption(t.name, "\u2026", [], "", true);
    r = await sortVia(t, said);
    if (r.result === "ask") r = { result: "fallback" };
  }
  put();
  const c = $("controls");
  if (r.result === "fallback") {
    const on = new Set();
    caption(t.name, "Which of these does that run into?", [], "You said: " + said);
    return user(new Promise(res => {
      c.className = "controls card";
      c.replaceChildren(el("p", { class: "lbl", text: "Tick every one that fits. Most answers touch more than one." }),
        ...t.opts.map((o, i) => { const bt = el("button", { class: "btn chk", type: "button", role: "checkbox", "aria-checked": "false", onclick: () => { if (on.has(i)) on.delete(i); else on.add(i); bt.setAttribute("aria-checked", String(on.has(i))); } }, el("i", { "aria-hidden": "true" }), el("span", { text: o[0] })); return bt; }),
        el("button", { class: "btn primary", type: "button", text: "Those are the ones", onclick: () => { c.replaceChildren(); c.className = "controls"; res(uniq([...on].sort().flatMap(i => t.opts[i][1]))); } }));
      addNone(c);
    }));
  }
  const on = new Set(r.barriers);
  caption(t.name, on.size ? "Here's my read of that. Change it if I'm off." : "Which of these does that run into?", [], "You said: " + said);
  return user(new Promise(res => {
    c.className = "controls card";
    c.replaceChildren(el("p", { class: "lbl", text: "Tick every one that fits. Most answers touch more than one." }),
      ...BKEYS.map(b => { const bt = el("button", { class: "btn chk", type: "button", role: "checkbox", "aria-checked": String(on.has(b)), onclick: () => { if (on.has(b)) on.delete(b); else on.add(b); bt.setAttribute("aria-checked", String(on.has(b))); } }, el("i", { "aria-hidden": "true" }), el("span", {}, BAR[b], el("small", { text: MEANS[b] }))); return bt; }),
      el("button", { class: "btn primary", type: "button", text: "Those are the ones", onclick: () => { c.replaceChildren(); c.className = "controls"; res(BKEYS.filter(b => on.has(b))); } }));
    addNone(c);
  }));
}
`;


// ---------- Phase 3: the invite gate on the screen (R5) ----------
// Copy rule (R4): the prototype has no copy for the waitlist, the invite panel, the name question or the share card.
// Copy for these screens was drafted in her voice and approved by Melissa on Dec 6, 2026.
// Fixed by the tests and CLAUDE.md: "<first name> invited you", "Invite two people", "Share this".
const GATE_JS = `
/* ---------- Phase 3: invite gate ---------- */
let INVITER = null, INVITES = null, REDEEMED = false;
async function postJSON(url, body) {
  try { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return await r.json(); } catch (e) { return { ok: false, reason: "network" }; }
}
async function gate() {
  let code = "";
  try { code = new URLSearchParams(location.search).get("invite") || ""; } catch (e) {}
  if (code) {
    const r = await postJSON("/api/invite/start", { code });
    if (r && r.ok === true) { INVITER = typeof r.inviter === "string" && r.inviter ? r.inviter : null; return opening(); }
  }
  return waitlist();
}
async function waitlist() {
  RUN++; S = fresh(); G = freshG(); layout(false); $("restart").hidden = true; $("line").hidden = true; $("stage").hidden = false; put(); setWeb();
  caption("", "This one's invite only, for now.", [], "Leave your work email and we'll send you an invite when a seat opens up.", true);
  for (;;) {
    const f = await form([{ k: "email", label: "Work email", email: true, ac: "email" }], "Put me on the list");
    const r = await postJSON("/api/waitlist", { email: f.email });
    if (r && r.ok === true) { $("controls").replaceChildren(); caption("", "You're on the list. We'll be in touch soon.", [], ""); return; }
  }
}
async function redeemOnce() {
  if (REDEEMED) return; REDEEMED = true;
  const r = await postJSON("/api/invite/redeem", { firstName: (G.person && G.person.first) || "", email: (G.person && G.person.email) || "" });
  INVITES = r && r.ok === true && Array.isArray(r.codes) ? r.codes : null;
}
function invitePanel() {
  if (!INVITES) return null;
  const base = location.origin + "/?invite=", note = el("p", { class: "fine", "aria-live": "polite" });
  const ask = (show) => postJSON("/api/invite/consent", { show }).then(r => { note.textContent = r && r.ok ? (show ? "Done. They'll see your first name." : "Got it. Your name stays off.") : ""; });
  return el("div", { class: "lead" }, el("h3", { text: "Invite two people" }),
    el("p", { text: "Know two leaders who'd want to find their AI return? Send them a link. Each one works once, for 14 days." }),
    ...INVITES.map(c => el("p", {}, el("span", { class: "invlink", text: base + c }))),
    el("p", { text: "Can we tell them you sent it? We'd show your first name only." }),
    el("div", { class: "acts" }, el("button", { class: "btn", type: "button", text: "Yes, show my name", onclick: () => ask(true) }), el("button", { class: "btn", type: "button", text: "No, keep me anonymous", onclick: () => ask(false) })),
    note);
}
/* Carol's walkthrough fixes (Dec 5, approved by Melissa) */
/* A way back from the front-lines detour, shown only while on it. */
const BACK = el("button", { class: "txt", id: "backtable", type: "button", hidden: true, text: "Back to the leadership table" });
$("restart").before(BACK);
function syncBack() { BACK.hidden = !(G && G.resume != null); }
BACK.addEventListener("click", () => {
  if (!G || G.resume == null) return;
  const k = G.resume; LOG.push({ __jump: k }); jumpTable(k);
});
function jumpTable(k) {
  G.resume = null; BACK.hidden = true;
  start(() => {
    $("stations").classList.remove("list", "today"); $("line").hidden = true; $("aside").replaceChildren();
    $("controls").replaceChildren(); $("controls").className = "controls"; put();
    return k < TOPICS.length ? topics(k) : execTally();
  });
}
/* Phase 4: capture and delivery (I1 to I3). Copy drafted in Melissa's voice, Dec 6. */
const BOOK_URL = "https://cal.com/melissa.m.reeve/roi-map";
function bookHref() {
  const u = new URL(BOOK_URL), p = (G && G.person) || {}, name = [p.first, p.last].filter(Boolean).join(" ");
  if (name) u.searchParams.set("name", name);
  if (p.email) u.searchParams.set("email", p.email);
  return u.toString();
}
let LEAD_SENT = false;
function sendLead() {
  // Only after a successful redeem: the server needs the person on the run cookie.
  if (LEAD_SENT || !INVITES) return; LEAD_SENT = true;
  const p = G.person || {}, x = startAt();
  postJSON("/api/lead", { first: p.first || "", last: p.last || "", org: p.org || "", email: p.email || "",
    barriers: BKEYS.filter(h => whats(h).length), startWith: x ? x.name : "", firstMove: G.decision || "", mapText: mapText(mapData()) });
}
/* Melissa's programs (Dec 6): one link each, titles and labels as on hyperadaptive.solutions/programs. */
const PROGRAMS = [
  ["Set direction", "AI North Star Workshop", "https://hyperadaptive.solutions/programs/north-star"],
  ["Prove it", "Applied AI Workshop", "https://hyperadaptive.solutions/programs/applied-ai-workshop"],
  ["Spread it", "AI Leads Accelerator", "https://hyperadaptive.solutions/programs/ai-leads-accelerator"],
  ["Run it", "90-Day Activation Hub", "https://hyperadaptive.solutions/programs/activation-hub"],
  ["Governance", "Governance Network Workshop", "https://hyperadaptive.solutions/programs/governance-network"],
  ["Private cohort", "Running Hyperadaptive Organizations", "https://hyperadaptive.solutions/class"]
];
function programsPanel() {
  return el("div", { class: "say2 programs" }, el("h3", { text: "Where should your AI transformation start?" }),
    el("ul", { class: "how" }, PROGRAMS.map(([k, name, href]) => el("li", {}, k + ": ", el("a", { href, target: "_blank", rel: "noopener", text: name })))));
}
function sharePanel() {
  // Carries none of their answers and not their name (R6, H5). Melissa's approved card is the starter post (Dec 6).
  const post = "It took me 12 minutes to see what's holding up our AI return. Worth it. It's invite only, so ask me for a link.";
  const note = el("p", { class: "fine", "aria-live": "polite" }), enc = encodeURIComponent(post);
  const go = (label, href) => el("a", { class: "btn", href, target: "_blank", rel: "noopener", text: label });
  return el("div", { class: "say2 share" }, el("h3", { text: "Share this" }), el("p", { class: "post", text: post }),
    el("div", { class: "acts" },
      go("Share on LinkedIn", "https://www.linkedin.com/feed/?shareActive=true&text=" + enc),
      go("Share on X", "https://twitter.com/intent/tweet?text=" + enc),
      go("Email it", "mailto:?subject=" + encodeURIComponent("Finding the ROI in AI") + "&body=" + enc),
      el("button", { class: "btn", type: "button", text: "Copy the post", onclick: () => { try { navigator.clipboard.writeText(post).then(() => { note.textContent = "Copied."; }).catch(() => {}); } catch (e) {} } })),
    note);
}
`;

// ---------- Melissa's tweak round, Dec 6 (after the voice review) ----------
// Copy marked "Melissa" is hers, word for word. Copy marked "draft" was written in her voice and flagged for her check.
const TWEAKS_JS = `
/* Melissa's tweak round, Dec 6. */
/* Back on every screen. Every answer the person gives is logged. Back replays the run from the start with all
   but the last answer, instantly and silently, so the screens, the countdown and the map stay exactly as the
   flow builds them. The sorter's answers are cached, so a replay never asks it again. */
let LOG = [], REPLAY = null, INRUN = false;
const SORTED = new Map();
const replaying = () => !!(REPLAY && REPLAY.length);
function user(p) {
  if (replaying()) {
    const v = REPLAY.shift();
    if (v && v.__jump != null) { LOG.push(v); syncGoBack(); jumpTable(v.__jump); return new Promise(() => {}); }
    LOG.push(v); syncGoBack(); return Promise.resolve(v);
  }
  return alive(p).then(v => { LOG.push(v); syncGoBack(); return v; });
}
const GOBACK = el("button", { class: "txt", id: "goback", type: "button", hidden: true, text: "\\u2190 Back" });
$("voice").before(GOBACK);
function syncGoBack() { GOBACK.hidden = !(INRUN && LOG.length > 0); }
GOBACK.addEventListener("click", () => {
  if (!LOG.length) return;
  REPLAY = LOG.slice(0, -1);
  if (TTS) TTS.stop().catch(() => {});
  $("stations").classList.remove("list", "today"); $("aside").replaceChildren(); $("strip").hidden = false;
  opening();
});
/* Progress through the diagnostic: from the PC story to the map, "Step 3 of 12". */
const PROG_EL = el("div", { class: "prog", id: "prog", hidden: true }, el("span", { class: "t" }), el("span", { class: "bar" }, el("i")));
$("cols").before(PROG_EL);
let PROG = null;
function progStart() {
  const hit = BKEYS.some(h => whats(h).length);
  const ns = G.level !== "exec" || (!G.star && !G.stalls.some(x => x.what === "your AI strategy") && !G.open.length);
  PROG = { i: 0, n: 9 + (hit ? 3 : 0) + (ns ? 2 : 0) + 2 };
}
function progStep(skip = 0) {
  if (!PROG) { PROG_EL.hidden = true; return; }
  PROG.i = Math.min(PROG.n, PROG.i + 1 + skip);
  PROG_EL.hidden = false; PROG_EL.querySelector(".t").textContent = "Step " + PROG.i + " of " + PROG.n;
  PROG_EL.querySelector("i").style.width = Math.round(100 * PROG.i / PROG.n) + "%";
}
function progEnd() { PROG = null; PROG_EL.hidden = true; }
/* None of the above, on every tick-box screen (Melissa). Ticking it clears the others; ticking another clears it. */
function addNone(c) {
  const boxes = [...c.querySelectorAll(".btn.chk")], prim = c.querySelector(".btn.primary");
  const none = el("button", { class: "btn chk none", type: "button", role: "checkbox", "aria-checked": "false" }, el("i", { "aria-hidden": "true" }), el("span", { text: "None of the above" }));
  none.addEventListener("click", () => { boxes.filter(b => b.getAttribute("aria-checked") === "true").forEach(b => b.click()); none.setAttribute("aria-checked", "true"); });
  boxes.forEach(b => b.addEventListener("click", () => { if (b.getAttribute("aria-checked") === "true") none.setAttribute("aria-checked", "false"); }));
  /* Its own row: an action, not a barrier, so it is not one of the barrier boxes. */
  const row = el("div", { class: "nonerow" }, none);
  if (prim) prim.before(row); else c.append(row);
}
/* The model download (Melissa): the PDF she supplied, with its CC BY attribution. */
const modelDl = () => el("p", { class: "dl" }, el("a", { class: "btn", href: "/downloads/Hyperadaptive-Model-CC-BY-4.0.pdf", download: "Hyperadaptive-Model-CC-BY-4.0.pdf", text: "Download the Hyperadaptive Model" }),
  el("span", { class: "fine", text: "\\u00a9 2026 Melissa M. Reeve. Licensed CC BY 4.0. Attribution: Melissa M. Reeve, Hyperadaptive Solutions, hyperadaptive.solutions/model" }));
/* The first structure: a select box, then why, in their own words (Melissa). */
function selectOne(opts, skipLabel) {
  return user(new Promise(res => {
    const c = $("controls"); c.className = "controls card"; const err = el("p", { class: "err", role: "alert" });
    const sel = el("select", { id: "firstpick", class: "sel", "aria-label": "Your first structure" }, el("option", { value: "", text: "Choose a structure" }), ...opts.map(o => el("option", { value: o, text: o })));
    const done = v => { c.replaceChildren(); c.className = "controls"; res(v); };
    c.replaceChildren(sel, err, el("button", { class: "btn primary", type: "button", text: "Next", onclick: () => { if (sel.value) done(sel.value); else err.textContent = "Choose one, or decide it with your team."; } }),
      el("div", { class: "acts" }, el("button", { class: "lnk", type: "button", text: skipLabel, onclick: () => done("") })));
  }));
}
/* The email screen (Melissa): their email, then an optional invite to up to two people, on the same screen. */
function emailForm() {
  return user(new Promise(res => {
    const c = $("controls"); c.className = "controls card"; const err = el("p", { class: "err", role: "alert" });
    const okEmail = v => /^\\S+@\\S+\\.\\S+$/.test(v);
    const mine = el("input", { id: "f_email", type: "email", autocomplete: "email" });
    const box = el("input", { id: "f_inv", type: "checkbox" });
    const a = el("input", { id: "f_inv1", type: "email", autocomplete: "off" }), b = el("input", { id: "f_inv2", type: "email", autocomplete: "off" });
    const more = el("div", { class: "invmore", hidden: true }, el("div", { class: "ifld" }, el("label", { class: "lbl", for: "f_inv1", text: "Their work email" }), a), el("div", { class: "ifld" }, el("label", { class: "lbl", for: "f_inv2", text: "Their work email (optional)" }), b));
    box.addEventListener("change", () => { more.hidden = !box.checked; if (box.checked) a.focus(); });
    const go = () => {
      const e = mine.value.trim(); if (!okEmail(e)) { err.textContent = "Enter an email address, such as name@company.com."; mine.focus(); return; }
      const inv = box.checked ? [a.value.trim(), b.value.trim()].filter(Boolean) : [];
      if (inv.some(x => !okEmail(x))) { err.textContent = "Check the email addresses for the people you're inviting."; return; }
      if (inv.some(x => x.toLowerCase() === e.toLowerCase())) { err.textContent = "Invite someone other than yourself."; return; }
      c.replaceChildren(); c.className = "controls"; res({ email: e, invite: inv });
    };
    [mine, a, b].forEach(i => i.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); go(); } }));
    c.replaceChildren(el("div", { class: "fld fld1" }, el("label", { class: "lbl", for: "f_email", text: "Work email" }), mine),
      el("label", { class: "invbox", for: "f_inv" }, box, el("span", { text: "This simulation is invite only. Would you like to send it to up to two other people?" })),
      more, err, el("button", { class: "btn primary", type: "button", text: "Show me my map", onclick: go }));
  }));
}
let INV_SENT = null;
function sendInvites() {
  const to = (G.inviteTo || []).filter(Boolean); if (!to.length || !INVITES || INV_SENT) return;
  const p = G.person || {};
  INV_SENT = postJSON("/api/invite/send", { emails: to, first: p.first || "", last: p.last || "", own: p.email || "" });
}
/* What clears it links to the offering (Melissa). The Knowledge Engine has no program of its own yet. */
const OFFER = { "AI Councils": "https://hyperadaptive.solutions/programs/governance-network", "AI Leads": "https://hyperadaptive.solutions/programs/ai-leads-accelerator", "AI Activation Hubs": "https://hyperadaptive.solutions/programs/activation-hub" };
/* The branded PDF of the map (Melissa). */
function pdfData(m) {
  return { by: m.by, date: m.date, lead: m.lead, board: m.board, decision: m.decision,
    rows: m.rows.map(r => ({ bar: BAR[r.h], means: MEANS[r.h], items: r.items.map(x => x.what.charAt(0).toUpperCase() + x.what.slice(1) + ". " + saidOf(x)), cost: r.cost, clear: r.clear, called: r.called, calledUrl: OFFER[r.called] || "", have: r.have, ex: r.ex ? r.ex[0] + ". " + r.ex[1] : "" })),
    system: m.system.map(x => ({ name: x.name, text: x.text })), star: m.star, starNote: "There isn't one people can repeat yet. That's why every team picks its own direction.",
    open: m.open, fine: [m.handled, m.untested].filter(Boolean).join(" "), programs: PROGRAMS.map(([k, name, href]) => ({ k, name, href })), book: bookHref() };
}
function pdfButton(m, status) {
  return el("button", { class: "btn primary", type: "button", id: "mappdf", text: "Download your map (PDF)", onclick: async () => {
    status.textContent = "Making your PDF\\u2026";
    try {
      const r = await fetch("/api/map/pdf", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pdfData(m)) });
      if (!r.ok) throw new Error(String(r.status));
      const u = URL.createObjectURL(await r.blob()), a = el("a", { href: u, download: "roi-map.pdf" }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
      status.textContent = "";
    } catch (e) { status.textContent = "The PDF didn't come through. Copy the map as text instead."; }
  } });
}
`;

function once(text, find, what) {
  const at = text.indexOf(find);
  if (at < 0) throw new Error(`patch '${what}': v13 text not found`);
  if (text.indexOf(find, at + 1) !== -1) throw new Error(`patch '${what}': v13 text found more than once`);
  return at;
}
function patch(text) {
  // 1. Replace classify(), from its first line to the line before topicAsk().
  const a = once(text, "async function classify(t, said) {", "classify start");
  const b = once(text, "function topicAsk(t) {", "classify end");
  if (b < a) throw new Error("patch 'classify': topicAsk comes before classify");
  text = text.slice(0, a) + CLASSIFY_NEW + text.slice(b);
  // 2. Remove the keyword table. Nothing else used it (checked: one use, in classify).
  const k = once(text, "const KW = {", "keyword table");
  const end = text.indexOf("};\n", k);
  text = text.slice(0, k) + "/* Phase 2: the keyword table (KW) is removed. R3: never fall back to keyword matching. */" + text.slice(end + 2);
  if (/\bKW\b/.test(text.replace("(KW)", ""))) throw new Error("patch: KW still referenced");
  // Phase 3 patches.
  // 3. Boot through the gate instead of straight into the opening.
  once(text, "\nopening();\n})();", "boot");
  text = text.replace("\nopening();\n})();", "\n" + GATE_JS + "\ngate();\n})();");
  // 4. "<first name> invited you" over the opening line, only when the inviter said yes.
  const op = 'caption("", "You bought the licenses and the pilots look good. So where\'s the return?", [],';
  once(text, op, "opening caption");
  text = text.replace(op, 'caption(INVITER ? INVITER + " invited you" : "", "You bought the licenses and the pilots look good. So where\'s the return?", [],');
  // 5. Reaching the map spends the code first, so the map can show the two new invites.
  once(text, "function showMap() {", "showMap");
  text = text.replace("function showMap() {", "async function showMap() { await redeemOnce(); sendLead(); return showMap0(); }\nfunction showMap0() {");
  // 7 to 14: Carol's walkthrough fixes (Dec 5). Melissa approved the code fixes and the copy changes.
  const rep = (find, repl, what) => { once(text, find, what); text = text.replace(find, repl); };
  // 7. Two barriers in one line ("Coordination and literacy"), in the smaller "many" size.
  rep('hws.length > 1 ? "That\'s " + hws.length + " barriers from one answer." : "One barrier this time.", [], echo, false, hws.map(h => BAR[h]));',
      'hws.length > 1 ? "That\'s " + hws.length + " barriers from one answer." : "One barrier this time.", [], echo, false, [joinNames(hws.map((h, i) => i ? BAR[h].toLowerCase() : BAR[h]))], hws.length > 1 ? "many" : "");', "barrier headline");
  // 8. The back button follows every screen change.
  rep('function caption(who, text, tags = [], note = "", quiet = false, big = null, tone = "") {\n', 'function caption(who, text, tags = [], note = "", quiet = false, big = null, tone = "") {\n  if (typeof syncBack === "function") syncBack();\n', "caption sync");
  // 9. The countdown pulses at 5 days or fewer.
  rep('const tick = d => { if (DAYS === 0) return; DAYS = Math.max(3, Math.min(DAYS, d)); $("days").textContent = String(DAYS); };',
      'const tick = d => { if (DAYS === 0) return; DAYS = Math.max(3, Math.min(DAYS, d)); $("days").textContent = String(DAYS); const c = $("days").closest(".clock"); if (c) c.classList.toggle("urgent", DAYS <= 5); };', "tick");
  rep('DAYS = 90; $("days").textContent = "90";', 'DAYS = 90; $("days").textContent = "90"; { const c = $("days").closest(".clock"); if (c) c.classList.remove("urgent"); }', "clock reset");
  // 10. The idea screen names the step and reads as an example, not a confirmation.
  rep('caption("Step " + (i + 1) + " · " + s.name, "What would you have AI do here?", [], s.idea ? "Pick this one, or say your own." : "");',
      'caption("Step " + (i + 1) + " · " + s.name, s.name + ": what would AI do here?", [], s.idea ? "Here\'s one idea, or type yours." : "");', "idea screen");
  // 11. The strategy question.
  rep('q: "What\'s your AI goal, in a line people across the company could repeat?"', 'q: "What\'s your AI goal? Say it in one line anyone in the company could repeat."', "strategy question");
  // 12. The finance setup line.
  rep('scene: "You lead finance. The board has asked what the AI licenses returned, and the budget is where they expect to see it."',
      'scene: "You lead finance. The board wants to know what the AI licenses returned, and they expect to see it in the budget."', "finance line");
  // 13. Say what AI-native means.
  rep('The support system smooths out the barriers to going AI-native.");', 'The support system smooths out the barriers to going AI-native. AI-native means AI is built into how the work runs, with people still in the loop.");', "AI-native");
  // 6. The invite panel and the share card, just above the map's buttons.
  const acts = '    el("div", { class: "acts" },\n      DL ? el("button"';
  once(text, acts, "map actions");
  text = text.replace(acts, '    programsPanel(), invitePanel(), sharePanel(),\n' + acts);
  // 14 to 16: phase 4. The map email is real now, so the prototype notes go, and the booking button arrives.
  rep('caption("", "Where should we send it?", [], "You\'ll also see it on the next screen. Prototype: nothing is sent or stored yet.");',
      'caption("", "Where should we send it?", [], "You\'ll also see it on the next screen.");', "email screen note");
  rep('el("p", { class: "fine", text: "Prototype: nothing was sent or saved. In the web app this map goes to " + (G.person.email || "your inbox") + ", and this is where you book." })),',
      'el("p", { class: "fine", text: "Your map is on its way to " + (G.person.email || "your inbox") + ". Want to talk it through? Book a time below." }),\n      el("p", {}, el("a", { class: "btn primary book", href: bookHref(), target: "_blank", rel: "noopener", text: "Book 30 minutes with Melissa" }))),', "map booking");
  rep('window.__roi = { G: () => G, S: () => S };', 'window.__roi = { G: () => G, S: () => S, mapText: () => mapText(mapData()) };', "test hook");
  // ---------- Melissa's tweak round, Dec 6 ----------
  text = text.replace("\n" + GATE_JS + "\ngate();\n})();", "\n" + GATE_JS + TWEAKS_JS + "\ngate();\n})();");
  // Copy (Melissa, word for word).
  rep('caption("", "Where do you want to play?", [], "Both end with your map.");', 'caption("", "Where do you want to play?", [], "Both end with a map that you can share with your leadership team and the board.");', "both end");
  rep('ctx: "Say it the way you\'d tell a peer."', 'ctx: "Say it the way you\'d tell a peer, type your response or choose from the options presented."', "peer line");
  rep('caption("The fifth barrier", "Process reinvention is the one you can\'t install.", proc ? [{ t: "Holding " + joinNames(whats("process")), c: "b" }] : [], "The people who do the work redesign it, and the four structures give them the room. It takes time, and it\'s where the biggest return sits.");',
      'caption("The fifth barrier", "Process reinvention is the one barrier that can\'t be installed.", proc ? [{ t: "Holding " + joinNames(whats("process")), c: "b" }] : [], "It will happen over and over as AI takes hold. The people who do the work redesign it, and the four structures give them the room. It takes time, and it\'s where the biggest return sits.");', "process reinvention");
  rep('caption(DAYS + " days to go", "Here\'s the story you can tell the board.", [], "", true);', 'caption(DAYS + " days to go", "Here\'s the story you can tell the board about your barriers.", [], "", true);', "board story");
  rep('speak("Here\'s the story you can tell the board. " + hit.map(', 'speak("Here\'s the story you can tell the board about your barriers. " + hit.map(', "board story voice");
  rep('caption("Your map is ready", "Who should we send your map to?", [], "Your name and company go at the top, so you can share it with your leadership team.");', 'caption("Your map is ready", "Who should we send your map to?", [], "");', "name screen note");
  // The detour, explained at the bottom of the barrier screen (draft).
  rep('" play out on the front lines." }));', '" play out on the front lines. Keep going on the leadership track, or take a detour to the front lines. When you\'re done with the detour, you\'ll come back to the leadership track." }));', "detour note");
  // Back: every user wait goes through user(), and side effects move after the answer, so a replay rebuilds them.
  rep('function ask({ prompt = "", chips = [], free = true, placeholder = "" }) {\n  return alive(new Promise(res => {', 'function ask({ prompt = "", chips = [], free = true, placeholder = "" }) {\n  return user(new Promise(res => {', "ask");
  rep('S.domain = await alive(p);', 'S.domain = await user(p);', "pick");
  rep('G.level = await alive(p);', 'G.level = await user(p);', "choice");
  rep('function topicAsk(t) {\n  return alive(new Promise(res => {', 'function topicAsk(t) {\n  return user(new Promise(res => {', "topicAsk");
  rep('function form(fields, label) {\n  return alive(new Promise(res => {', 'function form(fields, label) {\n  return user(new Promise(res => {', "form");
  rep('  await alive(new Promise(res => {\n    const msg = el("p", { class: "err" });', '  S.picks = await user(new Promise(res => {\n    const msg = el("p", { class: "err" });', "spot");
  rep('if (!S.picks.length) { msg.textContent = "Tap at least one step above."; return; } res(); }', 'if (!S.picks.length) { msg.textContent = "Tap at least one step above."; return; } res(S.picks.slice()); }', "spot value");
  rep('  return alive(new Promise(res => {\n    const c = $("controls"), pick = v => { G.have[x.hw] = v; c.replaceChildren(); c.className = "controls"; put(); $("stage").hidden = false; res(); };',
      '  progStep();\n  return user(new Promise(res => {\n    const c = $("controls"), pick = v => { c.replaceChildren(); c.className = "controls"; res(v); };', "structure");
  rep('c.className = "controls wide"; c.replaceChildren(el("p", { class: "prompt", text: "Where is your company on this today?" }), el("div", { class: "acts" }, b("We have this, the way it\'s described", "yes"), b(x.part, "part"), b("We don\'t have it yet", "no")));\n  }));',
      'c.className = "controls wide"; c.replaceChildren(el("p", { class: "prompt", text: "Where is your company on this today?" }), el("div", { class: "acts" }, b("We have this, the way it\'s described", "yes"), b(x.part, "part"), b("We don\'t have it yet", "no")));\n  })).then(v => { G.have[x.hw] = v; put(); $("stage").hidden = false; });', "structure after");
  rep('function speak(text) { if (TTS && VOICE && text', 'function speak(text) { if (TTS && VOICE && !replaying() && text', "quiet replay");
  rep('function opening() {\n  RUN++;', 'function opening() {\n  LOG = []; INRUN = true; syncGoBack(); progEnd();\n  RUN++;', "opening log");
  rep('if (Date.now() - armed < 4000) { armed = 0; b.textContent = "Start over"; return opening(); }', 'if (Date.now() - armed < 4000) { armed = 0; b.textContent = "Start over"; REPLAY = null; return opening(); }', "restart");
  rep('async function waitlist() {\n', 'async function waitlist() {\n  INRUN = false; syncGoBack();\n', "waitlist");
  // Progress: on from the PC story to the email screen.
  rep('async function install() {\n  $("line").hidden = true; put();', 'async function install() {\n  $("line").hidden = true; put(); progStart();', "progress start");
  rep('  if (typeof syncBack === "function") syncBack();\n', '  if (typeof syncBack === "function") syncBack();\n  if (PROG && text !== "\\u2026") progStep();\n', "progress step");
  // The model download.
  rep('  put(modelFig());\n  await next("Start with the first one");', '  put(modelFig(), modelDl());\n  await next("Start with the first one");', "model download");
  // The first structure: select, then why.
  rep('  caption("Your first move", "Which structure do you stand up first, and who owns it?", [], "Say it in your own words. It goes at the top of your map.");\n  const d = await ask({ chips: [{ label: "I\'ll decide that with my team", kind: "skip" }], placeholder: "Name the structure and the owner, by role" });\n  G.decision = d.kind === "skip" ? "" : d.text;',
      '  caption("Your first move", "Which structure do you stand up first?", [], "It goes at the top of your map.");\n  const first = await selectOne(STRUCTS.map(x => x.name), "I\'ll decide that with my team");\n  G.decision = "";\n  if (first) { caption("Your first move", "Why " + first + " first?", [], "Say it in your own words. It goes at the top of your map."); const w = await ask({ placeholder: "Why this one first" }); G.decision = first + ": " + w.text; }\n  else if (PROG) PROG.i++;', "first move");
  // North Star "Not yet" skips its follow-up step in the count.
  rep('if ((await choose("", [{ label: "Yes", key: "y" }, { label: "Not yet", key: "n" }])) === "y") {', 'const nsy = await choose("", [{ label: "Yes", key: "y" }, { label: "Not yet", key: "n" }]); if (nsy !== "y" && PROG) PROG.i++; if (nsy === "y") {', "north star count");
  // The email screen with the invite.
  rep('  caption("", "Where should we send it?", [], "You\'ll also see it on the next screen.");\n  Object.assign(G.person, await form([{ k: "email", label: "Work email", email: true, ac: "email" }], "Show me my map"));',
      '  caption("", "Where should we send it?", [], "");\n  { const f = await emailForm(); G.person.email = f.email; G.inviteTo = f.invite; }', "email screen");
  rep('async function showMap() { await redeemOnce(); sendLead(); return showMap0(); }', 'async function showMap() { await redeemOnce(); sendLead(); sendInvites(); progEnd(); return showMap0(); }', "send invites");
  // The map: offering links, the PDF, a clear booking block.
  rep('r.called ? el("span", { class: "q", text: "Hyperadaptive calls this " + r.called + "." }) : null', 'r.called ? el("span", { class: "q" }, "Hyperadaptive calls this ", OFFER[r.called] ? el("a", { href: OFFER[r.called], target: "_blank", rel: "noopener", text: r.called }) : r.called, ".") : null', "offer links");
  rep('    el("div", { class: "acts" },\n      DL ? el("button"', '    el("div", { class: "acts" }, pdfButton(m, status),\n      DL ? el("button"', "pdf button");
  rep('el("p", {}, el("a", { class: "btn primary book"', 'el("p", { class: "bookp" }, el("a", { class: "btn primary book"', "booking block");
  return text;
}

// ---------- sorter content, from the script (single source) ----------
function constBlock(text, name) {
  const at = once(text, `const ${name} = `, name);
  let i = text.indexOf("=", at) + 1, depth = 0, started = false;
  for (; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') { i++; while (text[i] !== '"') { if (text[i] === "\\") i++; i++; } continue; }
    if (ch === "{" || ch === "[") { depth++; started = true; }
    if (ch === "}" || ch === "]") depth--;
    if (started && depth === 0) return text.slice(at, i + 1) + ";";
  }
  throw new Error(`could not read ${name}`);
}
const ctx = {};
const patched = patch(js);
// Read from the patched script, so the sorter sees the questions as the executive now sees them.
vm.runInNewContext(["BKEYS", "BAR", "MEANS", "LOOKS", "TOPICS"].map((n) => constBlock(patched, n)).join("\n") + "\nthis.out = { BKEYS, BAR, MEANS, LOOKS, TOPICS: TOPICS.map(t => ({ id: t.id, name: t.name, q: t.q })) };", ctx);
const content = ctx.out;
if (content.BKEYS.join() !== "governance,connectivity,coordination,literacy,process") throw new Error("unexpected BKEYS in v13");

const banner = (what) => `/* GENERATED by scripts/extract-prototype.mjs from reference/prototype-v13.html. ${what} Do not edit; re-run the script. */\n`;
write("src/roi/roi.css", banner("Styles, verbatim apart from asset paths, plus the fixes at the end.") + HOST + css + FIXES_CSS);
if (markup.split(COUNTDOWN_OLD).length !== 2) throw new Error("countdown label not found exactly once in v13");
write("src/roi/markup.ts", banner("Body markup, verbatim apart from asset paths and the countdown label.") + "export const MARKUP: string = " + JSON.stringify(markup.replace(COUNTDOWN_OLD, COUNTDOWN_NEW)) + ";\n");
write("public/roi/engine.js", banner("The prototype's script, verbatim apart from the patches listed in the script.") + patched);
write("src/server/sorter/content.generated.mjs", banner("Melissa's barrier copy, read from the prototype.") + "export const CONTENT = " + JSON.stringify(content, null, 2) + ";\n");

console.log(`extract-prototype: ${ASSETS.length} assets, ${css.length} chars of CSS, ${markup.length} chars of markup, ${js.length} chars of script.`);
