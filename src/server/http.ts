import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { cookieFromHeader, readAdminToken } from "@/server/admin/core.mjs";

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
export function isAdmin(req: Request): boolean {
  const got = Buffer.from(req.headers.get("x-admin-secret") || "");
  const want = Buffer.from(env.adminSecret);
  if (got.length === want.length && timingSafeEqual(got, want)) return true;
  return readAdminToken(env.sessionSecret, env.adminSecret, cookieFromHeader(req.headers.get("cookie")));
}
