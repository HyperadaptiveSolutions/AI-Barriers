// Phase 4: capture and delivery. Pure logic, no I/O, so the rule tests can run it directly.
import { CONTENT } from "../sorter/content.generated.mjs";
import { FROM, DEBRIEF_UNTIL, P, H, BTN, LINKS, RAW, esc, layout, dayOf } from "../emails/core.mjs";

export const BOOK_URL = "https://cal.com/melissa.m.reeve/roi-map";
export { FROM };
export const STRUCTURES = ["AI Councils", "AI Leads", "AI Activation Hubs", "AI Knowledge Engine"];
const EMAIL_RE = /^[^\s@<>",;]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

const str = (v, max) => (typeof v === "string" && v.length <= max ? v.trim() : null);

/** Check a lead from the browser. Returns { ok: true, lead } or { ok: false, reason }. */
export function normalizeLead(b) {
  if (!b || typeof b !== "object") return { ok: false, reason: "body" };
  const first = str(b.first, 60), last = str(b.last ?? "", 60), org = str(b.org ?? "", 120), email = str(b.email, 200);
  const startWith = str(b.startWith ?? "", 60), firstMove = str(b.firstMove ?? "", 600), mapText = str(b.mapText, 20000);
  if (!first) return { ok: false, reason: "first_name" };
  if (!email || !EMAIL_RE.test(email)) return { ok: false, reason: "email" };
  if (last === null || org === null || firstMove === null) return { ok: false, reason: "field" };
  if (startWith === null || (startWith && !STRUCTURES.includes(startWith))) return { ok: false, reason: "start_with" };
  if (!mapText) return { ok: false, reason: "map" };
  if (!Array.isArray(b.barriers) || b.barriers.some((h) => !CONTENT.BKEYS.includes(h))) return { ok: false, reason: "barriers" };
  return { ok: true, lead: { first_name: first, last_name: last, org, email, barriers: [...new Set(b.barriers)], start_with: startWith, first_move: firstMove, map_text: mapText } };
}

/** Never send to addresses that cannot receive mail; a bounce costs the sending domain. */
export function sendable(email) {
  const domain = String(email).split("@")[1]?.toLowerCase() || "";
  return !!domain && !/(^|\.)(example\.(com|org|net)|example|test|invalid|localhost|local)$/.test(domain);
}

/** The booking link, prefilled the way Melissa gave it: ?name={first} {last}&email={email}. */
export function bookingUrl({ first_name = "", last_name = "", email = "" } = {}) {
  const u = new URL(BOOK_URL);
  const name = [first_name, last_name].filter(Boolean).join(" ");
  if (name) u.searchParams.set("name", name);
  if (email) u.searchParams.set("email", email);
  return u.toString();
}

const joinNames = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

/** The subject line, Melissa's copy (Dec 6). */
export const subjectFor = (lead) => `${lead.first_name}, your map: where your AI return is stuck`;

/**
 * The map email, rebuilt Dec 8 (Melissa): branded HTML in sections, the map attached as a PDF by the
 * route, and a plain-text version that still carries the full map text, so the email matches the screen (I2).
 * A sentence whose blank would be empty is left out: no barriers hit, no first move typed, no invites issued.
 * invites: links, or { url, expires_at } so the P.S. names the real last day (first-group codes run to January 9).
 */
export function mapEmail(lead, { invites = [], pdf = false } = {}) {
  const link = bookingUrl(lead);
  const names = lead.barriers.map((h) => CONTENT.BAR[h].toLowerCase());
  const n = names.length;
  const move = lead.first_move.replace(/[.\s]+$/, "");
  const held = n ? `Your return got held up in ${n} ${n === 1 ? "place" : "places"}: ${joinNames(names)}.` : "";
  const said = move ? `You said you'd start with “${move}.”` : "";
  const p2 = [held, said].filter(Boolean).join(" ");
  const inv = invites.map((x) => (typeof x === "string" ? { url: x, expires_at: null } : x));
  const last = inv.map((x) => x.expires_at).filter(Boolean).sort()[0];
  const ps = inv.length ? `P.S. This is invite-only for now. You get two invites, ${last ? "good through " + dayOf(last) : "good for 14 days"}:` : "";

  const blocks = [
    P(`Hi ${lead.first_name},`),
    P(pdf ? "Here's your map, as promised. It's attached as a PDF." : "Here's your map, as promised."),
    p2 ? H("Where your return is stuck.", p2) : null,
    H("Your 30-minute debrief.", `Liza Ridgway and I will go through your map with you, finish your board slide in your words and pressure-test your first move. Book any time through ${DEBRIEF_UNTIL}.`),
    BTN("Book your 30-minute debrief", link),
    H("Share it.", "Share it with your leadership team. They'll have their own read on which barrier is the biggest."),
    H("In 45 days.", "I'll send you a link to run it again, so you can see whether the barrier moved."),
  ];
  // Without the PDF (it failed to render), the HTML carries the map as text, as the email always did before.
  const asText = pdf ? null : RAW(`<pre style="white-space:pre-wrap;font:14px/1.6 Arial,sans-serif;border-top:1px solid #E7E0F0;padding-top:16px;margin:24px 0 0">${esc(lead.map_text)}</pre>`, "");
  const { html } = layout([...blocks, P("Melissa"), ps ? LINKS(ps, inv.map((x) => x.url)) : null, asText], { preheader: p2 || "Your map is attached.", sign: false });
  // Plain text: the same sections, then the sign-off and P.S., then the whole map.
  const text = [
    ...blocks.filter(Boolean).map((b) => b.text), "Melissa",
    ...(ps ? [[ps, ...inv.map((x) => x.url)].join("\n")] : []),
    "----------", lead.map_text, "",
  ].join("\n\n");
  return { from: FROM, to: [lead.email], subject: subjectFor(lead), text, html };
}
