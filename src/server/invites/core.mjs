// Invite gate rules (R5). Pure logic over a store, so the same rules run against
// the in-memory store in tests and Supabase in the app. Every route goes through here.
import { randomUUID } from "node:crypto";
import { normalizeCode, isWellFormed, makeCode } from "./code.mjs";

export const TTL_DAYS = 14;
export const NEW_CODES_PER_RUN = 2;
const DAY = 24 * 60 * 60 * 1000;
const EMAIL = /^\S+@\S+\.\S+$/;

export function expiresAt(issuedAt) {
  return new Date(new Date(issuedAt).getTime() + TTL_DAYS * DAY).toISOString();
}

function freshInvites(owner, now, n, rand) {
  const issued = new Date(now).toISOString();
  const codes = new Set();
  while (codes.size < n) codes.add(makeCode(rand));
  return [...codes].map((code) => ({ code, owner, issued_at: issued, expires_at: expiresAt(issued), spent_at: null, spent_by: null }));
}

/** Why a code can't be used, or null if it can. */
function refusal(inv, now, opts = {}) {
  if (!inv) return "unknown";
  // Melissa's developer code (Dec 6): reusable, never expires, refused where dev codes are off.
  if (inv.dev) return opts.allowDev === true ? null : "unknown";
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
  if (!r.ok && visitor) await store.recordFailure(visitor, new Date(now).toISOString());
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
  const runId = randomUUID();
  await store.insertRun({ id: runId, code, invited_by: inv.owner, started_at: new Date(now).toISOString(), completed_at: null, person_id: null });
  return { ok: true, code, runId, inviter };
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
  const personId = randomUUID();
  const at = new Date(now).toISOString();
  for (let attempt = 0; attempt < 3; attempt++) {
    const invites = freshInvites(personId, now, NEW_CODES_PER_RUN, rand);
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

export async function joinWaitlist(store, email, now = Date.now()) {
  const mail = typeof email === "string" ? email.trim().slice(0, 200) : "";
  if (!EMAIL.test(mail)) return { ok: false, reason: "email" };
  await store.addWaitlist({ email: mail, created_at: new Date(now).toISOString() });
  return { ok: true };
}

/** Melissa's first batch: codes with no owner. issuedAt lets a test make an old code. */
export async function issueCodes(store, count, now = Date.now(), rand) {
  const n = Number.isInteger(count) && count >= 1 && count <= 200 ? count : 0;
  if (!n) return { ok: false, reason: "count" };
  for (let attempt = 0; attempt < 3; attempt++) {
    const invites = freshInvites(null, now, n, rand);
    if ((await store.insertInvites(invites)) === "ok") return { ok: true, codes: invites.map((i) => i.code) };
  }
  return { ok: false, reason: "busy" };
}
