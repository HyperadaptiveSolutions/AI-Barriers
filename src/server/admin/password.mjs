// Admin password and reset links (Melissa, Dec 7). Pure logic over a small store, so the rule tests run it in memory.
// The password is stored as an scrypt hash. A reset link carries a random token; only its SHA-256 is stored.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);
export const MIN_LENGTH = 12, MAX_LENGTH = 200, LINK_MINUTES = 30, EMAILS_PER_HOUR = 3;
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

/** "Forgot password?": a one-time link to the admin address only, at most three an hour. Returns the email to send. */
export async function requestReset(store, counter, { adminEmail, origin }, now = Date.now()) {
  if (typeof adminEmail !== "string" || !EMAIL.test(adminEmail.trim())) return { ok: false, reason: "no_admin_email" };
  const since = new Date(now - 60 * 60 * 1000).toISOString();
  if ((await counter.count("admin-reset", "all", since)) >= EMAILS_PER_HOUR) return { ok: false, reason: "limit" };
  await counter.add("admin-reset", "all", new Date(now).toISOString());
  const token = randomBytes(32).toString("base64url");
  await store.insertReset({ token_hash: sha(token), created_at: new Date(now).toISOString(), expires_at: new Date(now + LINK_MINUTES * 60 * 1000).toISOString() });
  const link = origin + "/admin/reset?token=" + token;
  const text = "Someone asked to reset the admin password for Finding the ROI in AI.\n\nSet a new password here (the link works once, for " + LINK_MINUTES + " minutes):\n" + link + "\n\nIf this wasn't you, ignore this email. Your password stays as it is.\n";
  const html = "<p>Someone asked to reset the admin password for Finding the ROI in AI.</p><p><a href=\"" + link + "\">Set a new password</a> (the link works once, for " + LINK_MINUTES + " minutes):<br>" + link + "</p><p>If this wasn't you, ignore this email. Your password stays as it is.</p>";
  return { ok: true, email: { from: FROM, to: [adminEmail.trim()], subject: "Reset your admin password", text, html } };
}

/** The reset page: checks the new password first (a refused attempt keeps the link), then spends the link once. */
export async function completeReset(store, { token, password, again }, now = Date.now()) {
  if (typeof token !== "string" || !TOKEN.test(token)) return { ok: false, reason: "unknown" };
  if (typeof password !== "string" || password.length < MIN_LENGTH) return { ok: false, reason: "too_short" };
  if (password.length > MAX_LENGTH) return { ok: false, reason: "too_long" };
  if (password !== again) return { ok: false, reason: "mismatch" };
  const used = await store.useReset(sha(token), new Date(now).toISOString());
  if (used !== "ok") return { ok: false, reason: used };
  await store.setPassword(await hashPassword(password), new Date(now).toISOString());
  return { ok: true };
}

/** In memory, for the rule tests and INVITE_STORE=memory. */
export function memoryAuthStore() {
  let pw = null; const resets = new Map();
  return {
    _hash: () => pw && pw.hash,
    async getPassword() { return pw ? { ...pw } : null; },
    async setPassword(hash, at) { pw = { hash, version: (pw ? pw.version : 0) + 1, updated_at: at }; },
    async insertReset(row) { resets.set(row.token_hash, { ...row, used_at: null }); },
    async useReset(hash, at) {
      const r = resets.get(hash);
      if (!r) return "unknown";
      if (r.used_at) return "used";
      if (r.expires_at <= at) return "expired";
      r.used_at = at; return "ok";
    },
  };
}
