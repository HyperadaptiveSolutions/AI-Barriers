import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";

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

export function isAdmin(req: Request): boolean {
  const got = Buffer.from(req.headers.get("x-admin-secret") || "");
  const want = Buffer.from(env.adminSecret);
  return got.length === want.length && timingSafeEqual(got, want);
}
