// The admin panel's sign-in (Dec 6). Pure logic, so the rule tests run it directly.
import { createHmac, timingSafeEqual } from "node:crypto";
import { verifyPassword } from "./password.mjs";

export const ADMIN_COOKIE = "roi_admin";
export const ADMIN_HOURS = 8;
export const LOCK = { failures: 5, windowMin: 15 };

// The signing key mixes in the admin secret, so changing that secret signs everyone out.
const keyOf = (sessionSecret, adminSecret) => createHmac("sha256", sessionSecret).update("admin-cookie:" + adminSecret).digest();
const sign = (key, body) => createHmac("sha256", key).update(body).digest("base64url");

/** A signed admin token that expires after 8 hours. */
// version: the password's version. Setting a new password raises it, which ends every older session.
export function makeAdminToken(sessionSecret, adminSecret, now = Date.now(), version = 0) {
  const body = Buffer.from(JSON.stringify({ k: "admin", v: version, exp: now + ADMIN_HOURS * 3600 * 1000 })).toString("base64url");
  return body + "." + sign(keyOf(sessionSecret, adminSecret), body);
}

/** True only for an untampered, unexpired token signed with today's secrets. */
export function readAdminToken(sessionSecret, adminSecret, token, now = Date.now(), version = 0) {
  if (typeof token !== "string" || !sessionSecret || !adminSecret) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig) return false;
  const want = Buffer.from(sign(keyOf(sessionSecret, adminSecret), body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return false;
  try {
    const v = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return v.k === "admin" && typeof v.exp === "number" && v.exp > now && (v.v ?? 0) === version;
  } catch { return false; }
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

/**
 * One sign-in attempt: Melissa's password (once she has set one) or ADMIN_SECRET (scripts, tests). Locked after 5 wrong passwords in 15 minutes from one visitor;
 * only wrong passwords count, so signing in never locks anyone.
 * store: { count(bucket, key, sinceIso), add(bucket, key, atIso) } (the spend-limit counter).
 */
export async function signIn(store, { visitor, password, adminSecret, passwordHash = null }, now = Date.now()) {
  const key = "visitor:" + (visitor || "unknown");
  const since = new Date(now - LOCK.windowMin * 60 * 1000).toISOString();
  if ((await store.count("admin-login", key, since)) >= LOCK.failures) return { ok: false, reason: "locked" };
  if (adminSecret && typeof password === "string" && same(password, adminSecret)) return { ok: true };
  if (passwordHash && (await verifyPassword(password, passwordHash))) return { ok: true };
  await store.add("admin-login", key, new Date(now).toISOString());
  return { ok: false, reason: "wrong" };
}
