import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { cookieFromHeader, sessionAdmin, SECRET_ADMIN } from "@/server/admin/core.mjs";
import { accountStore } from "@/server/admin/store";
import type { Admin } from "@/server/admin/password.mjs";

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

/**
 * Who is calling as an admin: the x-admin-secret header (scripts, CI) or an ADMIN_SECRET sign-in gives SECRET_ADMIN;
 * a panel cookie gives that admin, while their account is active and their password unchanged. Null otherwise.
 */
export async function adminOf(req: Request): Promise<Admin | typeof SECRET_ADMIN | null> {
  const got = Buffer.from(req.headers.get("x-admin-secret") || "");
  const want = Buffer.from(env.adminSecret);
  if (got.length === want.length && timingSafeEqual(got, want)) return SECRET_ADMIN;
  const token = cookieFromHeader(req.headers.get("cookie"));
  if (!token) return null;
  return sessionAdmin(accountStore(), env.sessionSecret, env.adminSecret, token).catch(() => null);
}
export const isAdmin = async (req: Request): Promise<boolean> => (await adminOf(req)) !== null;
