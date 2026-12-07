// Admin accounts (Melissa, Dec 7): several admins, each with their own email and password, managed in the panel.
// Pure logic over a small store, so the rule tests run it in memory. Passwords are scrypt hashes.
// A reset or set-up link carries a random token; only its SHA-256 is stored.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);
export const MIN_LENGTH = 12, MAX_LENGTH = 200, LINK_MINUTES = 30, INVITE_HOURS = 72, EMAILS_PER_HOUR = 3, INVITES_PER_HOUR = 20, NAME_MAX = 80;
const FROM = "Finding the ROI in AI <map@notification.hyperadaptive.solutions>";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN = /^[A-Za-z0-9_-]{40,64}$/;
const sha = (t) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(pw) {
  const salt = randomBytes(16), N = 16384, r = 8, p = 1;
  const key = await scrypt(pw, salt, 32, { N, r, p });
  return ["scrypt", N, r, p, salt.toString("base64url"), Buffer.from(key).toString("base64url")].join("$");
}
export async function verifyPassword(pw, stored) {
  if (typeof pw !== "string" || !pw || typeof stored !== "string") return false;
  const [kind, N, r, p, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = Buffer.from(await scrypt(pw, Buffer.from(salt, "base64url"), want.length, { N: +N, r: +r, p: +p }));
  return got.length === want.length && timingSafeEqual(got, want);
}

const norm = (e) => (typeof e === "string" ? e.trim().toLowerCase() : "");
const iso = (t) => new Date(t).toISOString();
const isOwner = (email, owners) => (owners || []).map(norm).filter(Boolean).includes(norm(email));
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The owner addresses from ADMIN_EMAIL (comma-separated allowed). */
export function ownerList(v) {
  return String(v || "").split(",").map(norm).filter((e) => EMAIL.test(e));
}

async function newLink(store, adminId, purpose, now, ms, origin) {
  const token = randomBytes(32).toString("base64url");
  await store.insertReset({ token_hash: sha(token), admin_id: adminId, purpose, created_at: iso(now), expires_at: iso(now + ms) });
  return origin + "/admin/reset?token=" + token;
}

/** The active admin with this email, or null. */
export async function findAdmin(store, email) {
  const e = norm(email);
  return EMAIL.test(e) ? store.getByEmail(e) : null;
}
export const listAdmins = (store) => store.listActive();

/**
 * "Forgot password?": a one-time link to that admin's own address, at most three an hour per address.
 * The owner (ADMIN_EMAIL) is an admin from the start: the first request creates the account.
 */
export async function requestReset(store, counter, { email, ownerEmails, origin }, now = Date.now()) {
  const e = norm(email);
  if (!EMAIL.test(e)) return { ok: false, reason: "email" };
  let admin = await store.getByEmail(e);
  if (!admin && isOwner(e, ownerEmails)) {
    const r = await store.insertAdmin({ email: e, name: null, added_by: null, created_at: iso(now) });
    admin = r === "exists" ? await store.getByEmail(e) : r;
  }
  if (!admin) return { ok: false, reason: "not_admin" };
  const key = "email:" + sha(e).slice(0, 40); // never the address itself
  if ((await counter.count("admin-reset", key, iso(now - 3600e3))) >= EMAILS_PER_HOUR) return { ok: false, reason: "limit" };
  await counter.add("admin-reset", key, iso(now));
  const link = await newLink(store, admin.id, "reset", now, LINK_MINUTES * 60e3, origin);
  const text = "Someone asked to reset your admin password for Finding the ROI in AI.\n\nSet a new password here (the link works once, for " + LINK_MINUTES + " minutes):\n" + link + "\n\nIf this wasn't you, ignore this email. Your password stays as it is.\n";
  const html = "<p>Someone asked to reset your admin password for Finding the ROI in AI.</p><p><a href=\"" + link + "\">Set a new password</a> (the link works once, for " + LINK_MINUTES + " minutes):<br>" + link + "</p><p>If this wasn't you, ignore this email. Your password stays as it is.</p>";
  return { ok: true, email: { from: FROM, to: [e], subject: "Reset your admin password", text, html } };
}

/** Add an admin from the panel: emails them, and only them, a link to set their password (72 hours). */
export async function inviteAdmin(store, counter, { by, email, name, origin }, now = Date.now()) {
  const e = norm(email), n = typeof name === "string" ? name.replace(/\s+/g, " ").trim() : "";
  if (!EMAIL.test(e) || e.length > 200) return { ok: false, reason: "email" };
  if (!n || n.length > NAME_MAX) return { ok: false, reason: "name" };
  const key = "by:" + (by || "secret"); // an admin id (uuid) fits the 64-character key
  if ((await counter.count("admin-invite", key, iso(now - 3600e3))) >= INVITES_PER_HOUR) return { ok: false, reason: "limit" };
  const admin = await store.insertAdmin({ email: e, name: n, added_by: by || null, created_at: iso(now) });
  if (admin === "exists") return { ok: false, reason: "exists" };
  await counter.add("admin-invite", key, iso(now));
  const inviter = by ? await store.getById(by) : null;
  const who = inviter ? (inviter.name || inviter.email) : "Hyperadaptive Solutions";
  const link = await newLink(store, admin.id, "invite", now, INVITE_HOURS * 3600e3, origin);
  const text = "Hi " + n + ",\n\n" + who + " added you as an admin for Finding the ROI in AI. You can issue invite codes and see leads.\n\nSet your password here (the link works once, for " + INVITE_HOURS + " hours):\n" + link + "\n\nThen sign in at " + origin + "/admin with this email address.\n";
  const html = "<p>Hi " + esc(n) + ",</p><p>" + esc(who) + " added you as an admin for Finding the ROI in AI. You can issue invite codes and see leads.</p><p><a href=\"" + link + "\">Set your password</a> (the link works once, for " + INVITE_HOURS + " hours):<br>" + link + "</p><p>Then sign in at " + origin + "/admin with this email address.</p>";
  return { ok: true, admin, email: { from: FROM, to: [e], subject: "You're an admin for Finding the ROI in AI", text, html } };
}

/** Remove an admin: ends their sessions and sign-in. Nobody removes themselves, the owner, or the last admin. */
export async function removeAdmin(store, { by, id, ownerEmails }, now = Date.now()) {
  const a = typeof id === "string" ? await store.getById(id) : null;
  if (!a) return { ok: false, reason: "unknown" };
  if (by && by === id) return { ok: false, reason: "self" };
  if (isOwner(a.email, ownerEmails)) return { ok: false, reason: "owner" };
  if ((await store.listActive()).length <= 1) return { ok: false, reason: "last" };
  await store.removeAdmin(id, iso(now));
  return { ok: true };
}

/** The reset page: checks the new password first (a refused attempt keeps the link), then spends the link once. */
export async function completeReset(store, { token, password, again }, now = Date.now()) {
  if (typeof token !== "string" || !TOKEN.test(token)) return { ok: false, reason: "unknown" };
  if (typeof password !== "string" || password.length < MIN_LENGTH) return { ok: false, reason: "too_short" };
  if (password.length > MAX_LENGTH) return { ok: false, reason: "too_long" };
  if (password !== again) return { ok: false, reason: "mismatch" };
  const hash = await hashPassword(password);
  const used = await store.useReset(sha(token), hash, iso(now));
  return used === "ok" ? { ok: true } : { ok: false, reason: used };
}

/** In memory, for the rule tests and INVITE_STORE=memory. */
export function memoryAccountStore() {
  const admins = new Map(), resets = new Map(); let n = 0;
  const copy = (a) => (a ? { ...a } : null);
  const active = (a) => a && !a.removed_at;
  return {
    async getByEmail(email) { return copy([...admins.values()].find((a) => active(a) && a.email === email)); },
    async getById(id) { const a = admins.get(id); return active(a) ? copy(a) : null; },
    async listActive() { return [...admins.values()].filter(active).sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.n - b.n)).map(copy); },
    async insertAdmin({ email, name, added_by, created_at }) {
      if ([...admins.values()].some((a) => active(a) && a.email === email)) return "exists";
      const id = "00000000-0000-4000-8000-" + String(++n).padStart(12, "0");
      const a = { id, n, email, name, added_by, created_at, password_hash: null, version: 1, removed_at: null };
      admins.set(id, a); return copy(a);
    },
    async removeAdmin(id, at) { const a = admins.get(id); if (a) { a.removed_at = at; a.version += 1; a.password_hash = null; } },
    async insertReset(row) { resets.set(row.token_hash, { ...row, used_at: null }); },
    async useReset(hash, pwHash, at) {
      const r = resets.get(hash);
      if (!r) return "unknown";
      const a = admins.get(r.admin_id);
      if (!active(a)) return "unknown";
      if (r.used_at) return "used";
      if (r.expires_at <= at) return "expired";
      r.used_at = at; a.password_hash = pwHash; a.version += 1; a.password_set_at = at;
      return "ok";
    },
  };
}
