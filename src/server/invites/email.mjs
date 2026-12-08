// Melissa's ending (Dec 6): the executive can have the app email their two invites.
// Pure logic, so the rule tests run it directly. Copy drafted in Melissa's voice for her check.
import { FROM } from "../leads/core.mjs";
import { dayOf } from "../emails/core.mjs";

const EMAIL_RE = /^[^\s@<>",;]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 1 or 2 addresses, lowercased and deduplicated, never the sender's own. */
export function parseInviteEmails(body, own) {
  const list = body && Array.isArray(body.emails) ? body.emails : null;
  if (!list || list.length > 3 || list.some((e) => typeof e !== "string")) return { ok: false, reason: "emails" };
  const emails = [...new Set(list.map((e) => e.trim().toLowerCase()).filter(Boolean))]; // blank fields are fine
  if (!emails.length || emails.length > 2) return { ok: false, reason: "emails" };
  if ( emails.some((e) => e.length > 200 || !EMAIL_RE.test(e))) return { ok: false, reason: "email" };
  if (own && emails.includes(String(own).trim().toLowerCase())) return { ok: false, reason: "self" };
  return { ok: true, emails };
}

export const inviteEmailRules = ({ run, cap = 80 }) => [
  { key: "run:" + run, limit: 2, windowMin: 14 * 1440 },
  { key: "all", limit: cap, windowMin: 1440 },
];

export function inviteEmail({ to, first, last = "", link, expires_at = null }) {
  const name = [first, last].filter(Boolean).join(" ");
  const subject = `${name} invited you to Finding the ROI in AI`;
  const p = [
    `${first} just ran Finding the ROI in AI and saved you a seat.`,
    "It's a 15-minute simulation for executives. You answer three questions about your AI rollout, see which barriers are holding up your return, and leave with a map you can share with your leadership team and the board.",
    expires_at ? `It's invite only. Your link works once, through ${dayOf(expires_at)}:` : "It's invite only. Your link works once, for 14 days:",
  ];
  const text = [p[0], "", p[1], "", p[2], link, "", "Melissa"].join("\n");
  const html = `<div style="font:16px/1.55 Arial,sans-serif;color:#1A1228;max-width:560px">` +
    `<p>${esc(p[0])}</p><p>${esc(p[1])}</p><p>${esc(p[2])}<br><a href="${esc(link)}" style="color:#4628D1;font-weight:bold">${esc(link)}</a></p><p>Melissa</p></div>`;
  return { from: FROM, to: [to], subject, text, html };
}
