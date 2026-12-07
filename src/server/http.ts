import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { cookieFromHeader, readAdminToken } from "@/server/admin/core.mjs";
import { passwordVersion } from "@/server/admin/store";

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

export async function body(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const v = await req.json();
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** The admin secret in the x-admin-secret header (scripts, CI), or the admin panel's signed cookie. */
// Async since Dec 7: a cookie is checked against the password's version, so a reset ends older sessions.
export async function isAdmin(req: Request): Promise<boolean> {
  const got = Buffer.from(req.headers.get("x-admin-secret") || "");
  const want = Buffer.from(env.adminSecret);
  if (got.length === want.length && timingSafeEqual(got, want)) return true;
  const token = cookieFromHeader(req.headers.get("cookie"));
  if (!token || !readAdminToken(env.sessionSecret, env.adminSecret, token, Date.now(), readVersionOf(token))) return false;
  return readVersionOf(token) === (await passwordVersion().catch(() => -1));
}
// The version inside a token whose signature readAdminToken has checked.
function readVersionOf(token: string): number {
  try { const v = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString("utf8")).v; return typeof v === "number" ? v : 0; } catch { return -1; }
}
