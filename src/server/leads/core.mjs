// Phase 4: capture and delivery. Pure logic, no I/O, so the rule tests can run it directly.
import { CONTENT } from "../sorter/content.generated.mjs";

export const BOOK_URL = "https://cal.com/melissa.m.reeve/30min";
export const FROM = "Melissa Reeve <map@notification.hyperadaptive.solutions>";
export const SUBJECT = "Your map: finding the ROI in AI";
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

/** The booking link, prefilled. Cal.com reads name, email and the "organization" field from the query. */
export function bookingUrl({ first_name = "", last_name = "", email = "", org = "" } = {}) {
  const u = new URL(BOOK_URL);
  const name = [first_name, last_name].filter(Boolean).join(" ");
  if (name) u.searchParams.set("name", name);
  if (email) u.searchParams.set("email", email);
  if (org) u.searchParams.set("organization", org);
  return u.toString();
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The map email. The map text is the browser's own mapText(), so the email matches the screen (I2). */
export function mapEmail(lead) {
  const link = bookingUrl(lead);
  const intro = `Hi ${lead.first_name}, here's your map, as promised. Share it with your leadership team. And if you'd like to talk it through, grab a time with me: ${link}`;
  const text = `${intro}\n\nMelissa\n\n${lead.map_text}\n`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#fff;color:#1A1228;font:15px/1.6 Arial,sans-serif">` +
    `<div style="max-width:640px;margin:0 auto"><p>Hi ${esc(lead.first_name)}, here's your map, as promised. Share it with your leadership team. And if you'd like to talk it through, <a href="${esc(link)}">grab a time with me</a>.</p><p>Melissa</p>` +
    `<pre style="white-space:pre-wrap;font:15px/1.6 Arial,sans-serif;border-top:1px solid #ddd;padding-top:16px">${esc(lead.map_text)}</pre></div></body></html>`;
  return { from: FROM, to: [lead.email], subject: SUBJECT, text, html };
}
