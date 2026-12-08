// Branded HTML emails (Melissa, Dec 8): logo, Aileron where the mail app allows it, clear sections,
// one column that reads on a phone, and a plain-text version of each. Pure logic, so the rule tests run it.
// Copy approved by Melissa in the "Add $75 checkout and fix journey gaps" thread, Dec 8.

/** Assets load from the live site, so an email still looks right after a preview is gone. */
export const SITE = "https://map.hyperadaptive.solutions";
export const FROM = "Melissa M. Reeve <map@notification.hyperadaptive.solutions>";
export const DEBRIEF_UNTIL = "January 23";
const C = { deep: "#3B10A5", act: "#4628D1", text: "#1A1228", muted: "#5D5470", rule: "#E7E0F0", soft: "#F4F1FE" };
const FONT = "Aileron,Arial,Helvetica,sans-serif";

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The five things the $75 covers, in Melissa's words and order. */
export const VALUE = [
  ["Assessment and personalized map", 245],
  ["30-minute debrief with Melissa and Liza", 450],
  ["Board-ready slide in your words", 175],
  ["45-day re-run to see if the barrier moved", 115],
  ["6-month Hyperadaptive Substack subscription", 90],
];
export const PRICE = 75;
export const VALUE_LINE = "$1,075 value, $75 for this first group";

/** "January 9" from an ISO expiry, read in Mountain time (the codes end at midnight there). */
export function dayOf(iso) {
  const d = new Date(Date.parse(iso) - 1); // a code that ends at 07:00Z Jan 10 is good "through January 9"
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Denver" });
}

// ---- Building blocks. Every block has a text twin, so the plain-text version never drifts from the HTML.
export const P = (t) => ({ html: `<p style="margin:0 0 16px">${esc(t)}</p>`, text: t });
export const H = (t, body) => ({ html: `<p style="margin:0 0 16px"><b style="color:${C.deep}">${esc(t)}</b> ${esc(body)}</p>`, text: `${t} ${body}` });
export const BTN = (label, href) => ({
  html: `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:8px;background:${C.act}"><a href="${esc(href)}" style="display:inline-block;padding:14px 24px;font:bold 16px ${FONT};color:#ffffff;text-decoration:none;border-radius:8px">${esc(label)}</a></td></tr></table>`,
  text: `${label}: ${href}`,
});
export const LINKS = (intro, urls) => ({
  html: `<p style="margin:0 0 16px;color:${C.muted};font-size:14px">${esc(intro)}${urls.map((u) => `<br><a href="${esc(u)}" style="color:${C.act}">${esc(u)}</a>`).join("")}</p>`,
  text: [intro, ...urls].join("\n"),
});
export const RAW = (html, text) => ({ html, text });

/** The frame: logo band, the blocks, Melissa's sign-off, a quiet footer. */
export function layout(blocks, { preheader = "", sign = true } = {}) {
  const body = blocks.filter(Boolean);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">` +
    `<style>@font-face{font-family:Aileron;font-weight:400;src:url(${SITE}/fonts/aileron-400.woff2) format("woff2")}@font-face{font-family:Aileron;font-weight:800;src:url(${SITE}/fonts/aileron-800.woff2) format("woff2")}` +
    `@media (max-width:620px){.wrap{padding:20px 16px!important}}</style></head>` +
    `<body style="margin:0;padding:0;background:${C.soft}">` +
    (preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>` : "") +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.soft}"><tr><td align="center" style="padding:24px 12px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">` +
    `<tr><td style="background:${C.deep};padding:18px 28px"><img src="${SITE}/img/logo.png" alt="Hyperadaptive Solutions" height="32" style="display:block;height:32px;border:0"></td></tr>` +
    `<tr><td class="wrap" style="padding:28px;font:16px/1.6 ${FONT};color:${C.text}">` +
    body.map((b) => b.html).join("") + (sign ? `<p style="margin:0 0 4px">Melissa</p>` : "") +
    `</td></tr><tr><td style="padding:16px 28px;border-top:1px solid ${C.rule};font:12px/1.5 ${FONT};color:${C.muted}">Finding the ROI in AI. A staged simulation by Melissa M. Reeve, Hyperadaptive Solutions. Built on the Hyperadaptive Model for AI Integration, CC BY 4.0.</td></tr>` +
    `</table></td></tr></table></body></html>`;
  const text = body.map((b) => b.text).join("\n\n") + (sign ? "\n\nMelissa" : "");
  return { html, text };
}

// ---- 1. Request confirmation, sent as soon as someone requests an invite.
export function requestConfirmEmail({ email, first_name }) {
  const first = (first_name || "").trim();
  const { html, text } = layout([
    P(first ? `Hi ${first},` : "Hi,"),
    P("Got it. Thanks for requesting an invite to Finding the ROI in AI."),
    P("I read every request myself and reply within 24 hours. If it's a yes, you'll get your code and a link to start."),
  ], { preheader: "I read every request myself." });
  return { from: FROM, to: [email], subject: "Got it. Melissa replies within 24 hours", text, html };
}

// ---- 2. Approval, sent when Melissa approves a request in the admin panel.
export function approvalEmail({ email, first_name, code, link, expires_at, payExempt }) {
  const first = (first_name || "").trim();
  const { html, text } = layout([
    P(first ? `Hi ${first},` : "Hi,"),
    P(`You're in. Your code is ${code}.`),
    BTN("Start your run", link),
    payExempt
      ? P("It takes 15 minutes, and your debrief with me and Liza is included.")
      : P("It takes 15 minutes. When you start, there's a one-time $75 fee for this first group. It covers your map, a 30-minute debrief with me and Liza, a board-ready slide in your words, a re-run at 45 days and six months of my Substack. ($1,075 value.)"),
    P(`Your code works once, through ${dayOf(expires_at)}.`),
  ], { preheader: `Your code is ${code}.` });
  return { from: FROM, to: [email], subject: "You're in: your code for Finding the ROI in AI", text, html };
}

// ---- 4. The 45-day re-run.
export function rerunEmail({ email, first_name, first_move, link }) {
  const move = (first_move || "").replace(/[.\s]+$/, "");
  const { html, text } = layout([
    P(`Hi ${first_name},`),
    P(move ? `45 days ago you ran Finding the ROI in AI and said you'd start with “${move}.”` : "45 days ago you ran Finding the ROI in AI."),
    P("Run it again. It takes 15 minutes, and you'll see your new map next to your first one, so you can tell whether the barrier moved."),
    BTN("Run it again", link),
    P("No charge. It came with your first run. Your link works once, for 14 days."),
  ], { preheader: "See whether the barrier moved." });
  return { from: FROM, to: [email], subject: `${first_name}, did the barrier move?`, text, html };
}

// ---- 6. To Melissa, on each payment (internal).
export function paymentNotice({ to, name, email, code, amount }) {
  const who = [name, email].filter(Boolean).join(", ");
  const lines = [`Paid: ${who || "unknown"}, code ${code}, $${(amount / 100).toFixed(0)}.`, email ? `Comp a 6-month Substack subscription for ${email}.` : "Comp a 6-month Substack subscription (no email on the payment)."];
  return { from: FROM, to, subject: `Paid: ${who || code}`, text: lines.join("\n"), html: lines.map((l) => `<p>${esc(l)}</p>`).join("") };
}
