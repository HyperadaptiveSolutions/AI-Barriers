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
    return alive(new Promise(res => {
      c.className = "controls card";
      c.replaceChildren(el("p", { class: "lbl", text: "Tick every one that fits. Most answers touch more than one." }),
        ...t.opts.map((o, i) => { const bt = el("button", { class: "btn chk", type: "button", role: "checkbox", "aria-checked": "false", onclick: () => { if (on.has(i)) on.delete(i); else on.add(i); bt.setAttribute("aria-checked", String(on.has(i))); } }, el("i", { "aria-hidden": "true" }), el("span", { text: o[0] })); return bt; }),
        el("button", { class: "btn primary", type: "button", text: "Those are the ones", onclick: () => { c.replaceChildren(); c.className = "controls"; res(uniq([...on].sort().flatMap(i => t.opts[i][1]))); } }));
    }));
  }
  const on = new Set(r.barriers);
  caption(t.name, on.size ? "Here's my read of that. Change it if I'm off." : "Which of these does that run into?", [], "You said: " + said);
  return alive(new Promise(res => {
    c.className = "controls card";
    c.replaceChildren(el("p", { class: "lbl", text: "Tick every one that fits. Most answers touch more than one." }),
      ...BKEYS.map(b => { const bt = el("button", { class: "btn chk", type: "button", role: "checkbox", "aria-checked": String(on.has(b)), onclick: () => { if (on.has(b)) on.delete(b); else on.add(b); bt.setAttribute("aria-checked", String(on.has(b))); } }, el("i", { "aria-hidden": "true" }), el("span", {}, BAR[b], el("small", { text: MEANS[b] }))); return bt; }),
      el("button", { class: "btn primary", type: "button", text: "Those are the ones", onclick: () => { c.replaceChildren(); c.className = "controls"; res(BKEYS.filter(b => on.has(b))); } }));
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
  const k = G.resume; G.resume = null; BACK.hidden = true;
  start(() => {
    $("stations").classList.remove("list", "today"); $("line").hidden = true; $("aside").replaceChildren();
    $("controls").replaceChildren(); $("controls").className = "controls"; put();
    return k < TOPICS.length ? topics(k) : execTally();
  });
});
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
  // Carries none of their answers and not their name (R6, H5).
  return el("div", { class: "say2" }, el("h3", { text: "Share this" }), el("p", { text: "It took me 12 minutes to see what's holding up our AI return. Worth it. It's invite only, so ask me for a link." }));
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
