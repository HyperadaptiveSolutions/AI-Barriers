// The admin panel's sign-in (Dec 6). Pure logic, so the rule tests run it directly.
import { createHmac, timingSafeEqual } from "node:crypto";
import { findAdmin, verifyPassword } from "./password.mjs";

export const ADMIN_COOKIE = "roi_admin";
export const ADMIN_HOURS = 8;
export const LOCK = { failures: 5, windowMin: 15 };

// The signing key mixes in the admin secret, so changing that secret signs everyone out.
const keyOf = (sessionSecret, adminSecret) => createHmac("sha256", sessionSecret).update("admin-cookie:" + adminSecret).digest();
const sign = (key, body) => createHmac("sha256", key).update(body).digest("base64url");

/** A signed admin token that expires after 8 hours. who: { a: admin id (null for ADMIN_SECRET), v: that admin's version }. */
// Setting a new password or removing the admin raises the version, which ends every older session.
export function makeAdminToken(sessionSecret, adminSecret, now = Date.now(), who = { a: null, v: 0 }) {
  const body = Buffer.from(JSON.stringify({ k: "admin", a: who?.a ?? null, v: who?.v ?? 0, exp: now + ADMIN_HOURS * 3600 * 1000 })).toString("base64url");
  return body + "." + sign(keyOf(sessionSecret, adminSecret), body);
}

/** The token's { a, v } if it is untampered, unexpired and signed with today's secrets; otherwise null. */
export function readAdminToken(sessionSecret, adminSecret, token, now = Date.now()) {
  if (typeof token !== "string" || !sessionSecret || !adminSecret) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(sign(keyOf(sessionSecret, adminSecret), body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const v = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (v.k !== "admin" || typeof v.exp !== "number" || v.exp <= now) return null;
    return { a: typeof v.a === "string" ? v.a : null, v: typeof v.v === "number" ? v.v : 0 };
  } catch { return null; }
}

export const SECRET_ADMIN = Object.freeze({ id: null, email: null, name: "Admin secret", version: 0 });

/** Who a cookie belongs to: the active admin whose version still matches, SECRET_ADMIN for an ADMIN_SECRET sign-in, or null. */
export async function sessionAdmin(store, sessionSecret, adminSecret, token, now = Date.now()) {
  const t = readAdminToken(sessionSecret, adminSecret, token, now);
  if (!t) return null;
  if (t.a === null) return SECRET_ADMIN;
  const a = await store.getById(t.a);
  return a && a.version === t.v ? a : null;
}

export function cookieFromHeader(header, name = ADMIN_COOKIE) {
  const raw = String(header || "").split(/;\s*/).find((c) => c.startsWith(name + "="));
  return raw ? raw.slice(name.length + 1) : null;
}

export function adminCookie(token, secure) {
  return `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${ADMIN_HOURS * 3600}${secure ? "; Secure" : ""}`;
}
export const clearAdminCookie = (secure) => `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

/**
 * One sign-in attempt: an admin's own email and password, or ADMIN_SECRET (scripts, tests). Locked after 5 wrong tries in 15 minutes
 * from one visitor; only wrong tries count, so signing in never locks anyone.
 * counter: { count(bucket, key, sinceIso), add(bucket, key, atIso) } (the spend-limit counter). store: the admin accounts.
 */
export async function signIn(counter, store, { visitor, email, password, adminSecret }, now = Date.now()) {
  const key = "visitor:" + (visitor || "unknown");
  const since = new Date(now - LOCK.windowMin * 60 * 1000).toISOString();
  if ((await counter.count("admin-login", key, since)) >= LOCK.failures) return { ok: false, reason: "locked" };
  const e = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!e && adminSecret && typeof password === "string" && same(password, adminSecret)) return { ok: true, admin: null };
  if (e && typeof password === "string" && password) {
    const a = await findAdmin(store, e);
    if (await verifyPassword(password, a?.password_hash || DUMMY) && a?.password_hash) return { ok: true, admin: a };
  }
  await counter.add("admin-login", key, new Date(now).toISOString());
  return { ok: false, reason: "wrong" };
}
