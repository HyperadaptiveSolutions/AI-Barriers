// Invite gate rules (R5). Pure logic over a store, so the same rules run against
// the in-memory store in tests and Supabase in the app. Every route goes through here.
import { randomUUID } from "node:crypto";
import { normalizeCode, isWellFormed, makeCode } from "./code.mjs";

export const TTL_DAYS = 14;
export const NEW_CODES_PER_RUN = 2;
const DAY = 24 * 60 * 60 * 1000;
const EMAIL = /^\S+@\S+\.\S+$/;

/** First group (Melissa, Dec 7): every code issued before then works through the end of
 * January 9, 2027, Mountain time. After that, the plain 14 days. Whichever is later. */
export const FIRST_GROUP_FLOOR = "2027-01-10T07:00:00.000Z";
export function expiresAt(issuedAt) {
  const t = new Date(issuedAt).getTime() + TTL_DAYS * DAY;
  return new Date(Math.max(t, Date.parse(FIRST_GROUP_FLOOR))).toISOString();
}

const ORDINARY = Object.freeze({ source_partner: null, partner_hop: null, session_label: null });

/** $75 for the first group (Melissa, Dec 8). A code needs payment unless it is a dev code,
 * is marked pay_exempt (partner, comp or re-run), or a payment is recorded against it.
 * opts.payments is false until Stripe is configured, so nothing changes before then. */
export async function needsPayment(store, inv, opts = {}) {
  if (opts.payments !== true || !inv || inv.dev || inv.demo === true || inv.pay_exempt === true) return false;
  return !(await store.isPaid(inv.code));
}

function freshInvites(owner, now, n, rand, tag = ORDINARY) {
  const issued = new Date(now).toISOString();
  const codes = new Set();
  while (codes.size < n) codes.add(makeCode(rand));
  return [...codes].map((code) => ({ code, owner, issued_at: issued, expires_at: expiresAt(issued), spent_at: null, spent_by: null, ...tag }));
}

/**
 * Partner attribution (R5 addition, Melissa, Dec 6). The tag follows one referral hop, then stops:
 * a hop-0 code's new codes carry the partner at hop 1; a hop-1 code's new codes are ordinary.
 * The session label is stored only, and travels with the partner to hop 1.
 */
export function nextTag(inv) {
  // Partner codes skip the $75 (Melissa, Dec 8), at hop 1 as well as hop 0.
  if (inv && inv.source_partner && inv.partner_hop === 0) return { source_partner: inv.source_partner, partner_hop: 1, session_label: inv.session_label ?? null, pay_exempt: true };
  return ORDINARY;
}

/** Why a code can't be used, or null if it can. */
function refusal(inv, now, opts = {}) {
  if (!inv) return "unknown";
  // Melissa's developer code (Dec 6): reusable, never expires, refused where dev codes are off.
  if (inv.dev) return opts.allowDev === true ? null : "unknown";
  // Melissa's demo link (Dec 10): reusable, never expires, works in production too.
  if (inv.demo === true) return null;
  if (inv.spent_at) return "spent";
  if (new Date(now).getTime() >= new Date(inv.expires_at).getTime()) return "expired";
  return null;
}

export const GUESS_LIMIT = 20;           // refused codes per visitor
export const GUESS_WINDOW_MIN = 15;     // per this many minutes

/**
 * startRun with a limit on guessing: after GUESS_LIMIT refused codes from one
 * visitor (a hashed IP, never the raw address) in GUESS_WINDOW_MIN minutes,
 * every code is refused, even a good one, until the window passes.
 */
export async function guardedStart(store, raw, visitor, now = Date.now(), opts = {}) {
  const since = new Date(now - GUESS_WINDOW_MIN * 60 * 1000).toISOString();
  if (visitor && (await store.countFailures(visitor, since)) >= GUESS_LIMIT) return { ok: false, reason: "too_many" };
  const r = await startRun(store, raw, now, opts);
  if (!r.ok && r.reason !== "payment_required" && visitor) await store.recordFailure(visitor, new Date(now).toISOString());
  return r;
}

/**
 * Session start. Checks the code and opens a run. Does not spend the code:
 * an abandoned run leaves it unspent.
 * @returns {Promise<{ok: true, code: string, runId: string, inviter: string|null} | {ok: false, reason: string}>}
 */
export async function startRun(store, raw, now = Date.now(), opts = {}) {
  if (!isWellFormed(raw)) return { ok: false, reason: "invalid" };
  const code = normalizeCode(raw);
  const inv = await store.getInvite(code);
  const why = refusal(inv, now, opts);
  if (why) return { ok: false, reason: why };
  let inviter = null;
  if (inv.owner) {
    const p = await store.getPerson(inv.owner);
    if (p && p.show_name === true) inviter = p.first_name;
  }
  // No run (and no run cookie) until the code is paid for: the sorter and the map stay out of reach.
  if (await needsPayment(store, inv, opts)) return { ok: false, reason: "payment_required", code, inviter };
  const runId = randomUUID();
  await store.insertRun({ id: runId, code, invited_by: inv.owner, started_at: new Date(now).toISOString(), completed_at: null, person_id: null });
  return { ok: true, code, runId, inviter, rerunOf: inv.rerun_of ?? null, demo: inv.demo === true };
}

/**
 * Reaching the map. Spends the code, records the person and who invited them,
 * and issues exactly two new codes tied to that person, in one atomic store call.
 * @returns {Promise<{ok: true, personId: string, codes: string[]} | {ok: false, reason: string}>}
 */
export async function completeRun(store, { runId, code: raw, firstName, email }, now = Date.now(), rand, opts = {}) {
  const first = typeof firstName === "string" ? firstName.trim().slice(0, 60) : "";
  const mail = typeof email === "string" ? email.trim().slice(0, 200) : "";
  if (!first) return { ok: false, reason: "first_name" };
  if (!EMAIL.test(mail)) return { ok: false, reason: "email" };
  if (!isWellFormed(raw)) return { ok: false, reason: "invalid" };
  const code = normalizeCode(raw);
  const inv = await store.getInvite(code);
  const why = refusal(inv, now, opts);
  if (why) return { ok: false, reason: why };
  if (await needsPayment(store, inv, opts)) return { ok: false, reason: "payment_required" };
  // A 45-day re-run (Melissa, Dec 8) issues no new invites, so re-runs never loop. Nor does a demo run (Dec 10).
  const perRun = inv.rerun_of || inv.demo === true ? 0 : NEW_CODES_PER_RUN;
  const personId = randomUUID();
  const at = new Date(now).toISOString();
  for (let attempt = 0; attempt < 3; attempt++) {
    const invites = freshInvites(personId, now, perRun, rand, nextTag(inv));
    const r = await store.completeRun({
      runId: typeof runId === "string" ? runId : null,
      code,
      now: at,
      person: { id: personId, first_name: first, email: mail, invited_by: inv.owner, invite_code: code, show_name: false, created_at: at },
      invites
    });
    if (r === "ok") return { ok: true, personId, codes: invites.map((i) => i.code) };
    if (r === "spent") return { ok: false, reason: "spent" };
    // r === "collision": a new code clashed with an existing one. Draw again.
  }
  return { ok: false, reason: "busy" };
}

/** The inviter's yes or no on the map screen. Only that yes lets their name show. */
export async function setShowName(store, personId, show) {
  if (typeof personId !== "string" || typeof show !== "boolean") return { ok: false, reason: "bad_request" };
  const done = await store.setShowName(personId, show);
  return done ? { ok: true } : { ok: false, reason: "unknown" };
}

const field = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
/** Request an invite (landing page, Dec 7). Takes the form's answers, or a bare email from an old client. */
export async function joinWaitlist(store, input, now = Date.now()) {
  const f = typeof input === "string" ? { email: input } : input && typeof input === "object" ? input : {};
  const mail = typeof f.email === "string" ? f.email.trim().slice(0, 200) : "";
  if (!EMAIL.test(mail)) return { ok: false, reason: "email" };
  const row = {
    email: mail, created_at: new Date(now).toISOString(),
    first_name: field(f.first, 60), last_name: field(f.last, 60), role: field(f.role, 80),
    leads_ai: field(f.leads, 80), roi_owner: field(f.roi, 80), why: field(f.why, 500), via: field(f.via, 120)
  };
  await store.addWaitlist(row);
  return { ok: true, row };
}

/** The first group's size (Melissa, Dec 7). Only codes tagged first25 when issued count. */
export const FIRST_GROUP_SIZE = 25;
export async function invitesLeft(store) {
  return Math.max(0, FIRST_GROUP_SIZE - (await store.countFirst25()));
}

/** Melissa's first batch: codes with no owner. issuedAt lets a test make an old code. */
export const NOTE_MAX = 80;
/** A note on a code Melissa issues (admin panel): trimmed, 80 characters at most, blank means none. */
export function cleanNote(v) {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, NOTE_MAX);
  return t || null;
}
// issuedBy: the admin's email when issued from the panel (Dec 7); null from a script or ADMIN_SECRET.
const byOf = (v) => (typeof v === "string" && v.trim() ? v.trim().toLowerCase().slice(0, 200) : null);
export async function issueCodes(store, count, now = Date.now(), rand, note = null, issuedBy = null, opts = {}) {
  const demo = opts && opts.demo === true;
  const f25 = !demo && opts && opts.first25 === true, exempt = !demo && opts && opts.payExempt === true;
  const n = Number.isInteger(count) && count >= 1 && count <= 200 ? count : 0;
  if (!n) return { ok: false, reason: "count" };
  const nt = cleanNote(note);
  for (let attempt = 0; attempt < 3; attempt++) {
    const by = byOf(issuedBy);
    const invites = freshInvites(null, now, n, rand).map((i) => ({ ...i, ...(nt ? { note: nt } : {}), ...(by ? { issued_by: by } : {}), ...(f25 ? { first25: true } : {}), ...(exempt ? { pay_exempt: true } : {}), ...(demo ? { demo: true } : {}) }));
    if ((await store.insertInvites(invites)) === "ok") return { ok: true, codes: invites.map((i) => i.code) };
  }
  return { ok: false, reason: "busy" };
}

// ---- Partner attribution (R5 addition, Melissa, Dec 6). Server only, behind the admin secret.
export const PARTNER_SLUG = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const BATCH_MAX = 12;
export const SESSION_LABEL_MAX = 80;

/** Add a partner. slug: lowercase letters, digits and hyphens, 2 to 40 long. */
export async function addPartner(store, { slug, name } = {}, now = Date.now()) {
  if (typeof slug !== "string" || !PARTNER_SLUG.test(slug)) return { ok: false, reason: "slug" };
  const n = typeof name === "string" ? name.trim() : "";
  if (!n || n.length > 120) return { ok: false, reason: "name" };
  const r = await store.insertPartner({ slug, name: n, created_at: new Date(now).toISOString() });
  return r === "ok" ? { ok: true, partner: { slug, name: n } } : { ok: false, reason: "exists" };
}

/** A partner's batch: count (1 to 12) unspent codes with no owner, tagged at hop 0. */
export async function issuePartnerBatch(store, { partner, session, count, issuedBy } = {}, now = Date.now(), rand) {
  if (!Number.isInteger(count) || count < 1 || count > BATCH_MAX) return { ok: false, reason: "count" };
  const label = typeof session === "string" ? session.trim() : "";
  if (!label || label.length > SESSION_LABEL_MAX) return { ok: false, reason: "session" };
  if (typeof partner !== "string" || !PARTNER_SLUG.test(partner) || !(await store.getPartner(partner))) return { ok: false, reason: "partner" };
  for (let attempt = 0; attempt < 3; attempt++) {
    const by = byOf(issuedBy);
    const invites = freshInvites(null, now, count, rand, { source_partner: partner, partner_hop: 0, session_label: label, pay_exempt: true, ...(by ? { issued_by: by } : {}) });
    if ((await store.insertInvites(invites)) === "ok") return { ok: true, codes: invites.map((i) => i.code) };
  }
  return { ok: false, reason: "busy" };
}

/** The partner a run belongs to, from the code it started on: set at hop 0 and hop 1, null otherwise. */
export async function partnerOf(store, raw) {
  if (!isWellFormed(raw)) return null;
  const inv = await store.getInvite(normalizeCode(raw));
  return (inv && inv.source_partner) || null;
}

// ---- Invite requests and payment (Melissa, Dec 8).

/** Approve a request from the landing page: one First 25 code, noted with their name, and the row marked approved. */
export async function approveRequest(store, { email, payExempt = false, issuedBy = null } = {}, now = Date.now(), rand) {
  const mail = typeof email === "string" ? email.trim().slice(0, 200) : "";
  if (!EMAIL.test(mail)) return { ok: false, reason: "email" };
  const row = await store.findWaitlist(mail);
  if (!row) return { ok: false, reason: "unknown" };
  if (row.approved_code) return { ok: false, reason: "already", code: row.approved_code, row };
  const note = "Request: " + ([row.first_name, row.last_name].filter(Boolean).join(" ") || mail);
  const r = await issueCodes(store, 1, now, rand, note, issuedBy, { first25: true, payExempt: payExempt === true });
  if (!r.ok) return r;
  const code = r.codes[0];
  await store.markApproved(mail, code, new Date(now).toISOString());
  return { ok: true, code, row, expires_at: expiresAt(new Date(now).toISOString()), payExempt: payExempt === true };
}

/** Admin flag: this code skips payment (partner or comp), or no longer does. */
export async function setPayExempt(store, raw, exempt) {
  if (!isWellFormed(raw) || typeof exempt !== "boolean") return { ok: false, reason: "bad_request" };
  const done = await store.setPayExempt(normalizeCode(raw), exempt);
  return done ? { ok: true } : { ok: false, reason: "unknown" };
}

/** A code that can be paid for right now: well formed, usable, and not already paid or exempt. */
export async function payableCode(store, raw, now = Date.now(), opts = {}) {
  if (!isWellFormed(raw)) return { ok: false, reason: "invalid" };
  const code = normalizeCode(raw);
  const inv = await store.getInvite(code);
  const why = refusal(inv, now, opts);
  if (why) return { ok: false, reason: why };
  if (!(await needsPayment(store, inv, { ...opts, payments: true }))) return { ok: false, reason: "not_needed" };
  return { ok: true, code, invite: inv };
}

/** Record a paid Checkout Session once. "new" the first time, "known" after (webhook and return page both call this). */
export async function recordPayment(store, p) {
  if (!p || typeof p.session_id !== "string" || !isWellFormed(p.code)) return "bad";
  return store.insertPayment({ ...p, code: normalizeCode(p.code) });
}

/** The 45-day re-run (Melissa, Dec 8): one free code tied to the lead it re-runs. It issues no invites at the map. */
export async function issueRerunCode(store, leadId, now = Date.now(), rand) {
  if (typeof leadId !== "string" || !leadId) return { ok: false, reason: "lead" };
  for (let attempt = 0; attempt < 3; attempt++) {
    const invites = freshInvites(null, now, 1, rand).map((i) => ({ ...i, note: "45-day re-run", pay_exempt: true, rerun_of: leadId }));
    if ((await store.insertInvites(invites)) === "ok") return { ok: true, code: invites[0].code, expires_at: invites[0].expires_at };
  }
  return { ok: false, reason: "busy" };
}

/** Retire a demo link (Dec 10): it stops working at once and shows as used. Only a demo code can be retired here. */
export async function retireDemo(store, raw, now = Date.now()) {
  if (!isWellFormed(raw)) return { ok: false, reason: "invalid" };
  const done = await store.retireDemo(normalizeCode(raw), new Date(now).toISOString());
  return done ? { ok: true } : { ok: false, reason: "unknown" };
}
