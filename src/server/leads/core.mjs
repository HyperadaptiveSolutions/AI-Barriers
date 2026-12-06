// Phase 4: capture and delivery. Pure logic, no I/O, so the rule tests can run it directly.
import { CONTENT } from "../sorter/content.generated.mjs";

export const BOOK_URL = "https://cal.com/melissa.m.reeve/roi-map";
export const FROM = "Melissa M. Reeve <map@notification.hyperadaptive.solutions>";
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

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const joinNames = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

/** The subject line, Melissa's copy (Dec 6). */
export const subjectFor = (lead) => `${lead.first_name}, your map: where your AI return is stuck`;

/**
 * The map email, Melissa's copy (Dec 6), followed by the map itself.
 * A sentence whose blank would be empty is left out: no barriers hit, no first move typed, no invites issued.
 * The map text is the browser's own mapText(), so the email matches the screen (I2).
 */
export function mapEmail(lead, { invites = [] } = {}) {
  const link = bookingUrl(lead);
  const names = lead.barriers.map((h) => CONTENT.BAR[h].toLowerCase());
  const n = names.length;
  const move = lead.first_move.replace(/[.\s]+$/, "");
  const held = n ? `Your return got held up in ${n} ${n === 1 ? "place" : "places"}: ${joinNames(names)}.` : "";
  const said = move ? `You said you'd start with “${move}.”` : "";
  const p2 = [held, said].filter(Boolean).join(" ");
  const ps = invites.length ? `P.S. This is invite-only for now. You get two invites, good for 14 days:` : "";

  const text = [
    `Hi ${lead.first_name},`, "",
    "Here's your map, as promised.", "",
    ...(p2 ? [p2, ""] : []),
    "Share it with your leadership team. They'll have their own read on which barrier is the biggest.", "",
    "Want to pressure-test that first move? Grab 30 minutes with me. Bring the map.", "",
    `Book 30 minutes with Melissa: ${link}`, "",
    ...(ps ? [ps, ...invites, ""] : []),
    "Melissa", "",
    "----------", "",
    lead.map_text, "",
  ].join("\n");

  const P = (t) => `<p style="margin:0 0 16px">${t}</p>`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#fff;color:#1A1228;font:15px/1.6 Arial,sans-serif"><div style="max-width:640px;margin:0 auto">` +
    P(`Hi ${esc(lead.first_name)},`) + P("Here's your map, as promised.") + (p2 ? P(esc(p2)) : "") +
    P("Share it with your leadership team. They'll have their own read on which barrier is the biggest.") +
    P("Want to pressure-test that first move? Grab 30 minutes with me. Bring the map.") +
    `<p style="margin:0 0 24px"><a href="${esc(link)}" style="display:inline-block;background:#4628d1;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold">Book 30 minutes with Melissa</a></p>` +
    (ps ? P(esc(ps) + invites.map((u) => `<br><a href="${esc(u)}">${esc(u)}</a>`).join("")) : "") +
    P("Melissa") +
    `<pre style="white-space:pre-wrap;font:15px/1.6 Arial,sans-serif;border-top:1px solid #ddd;padding-top:16px;margin-top:24px">${esc(lead.map_text)}</pre></div></body></html>`;
  return { from: FROM, to: [lead.email], subject: subjectFor(lead), text, html };
}
