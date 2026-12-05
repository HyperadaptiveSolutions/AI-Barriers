import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";

// The run cookie: which code this browser started with, the run id, and (after
// the map) who they are. Signed with SESSION_SECRET, httpOnly, 24 hours.
// Same shape of protection as terrain-read's session cookie, without the jose dependency.
export type RunSession = { run: string; code: string; person?: string };
const NAME = "roi_run";
const MAX_AGE = 60 * 60 * 24;

const sign = (body: string) => createHmac("sha256", env.sessionSecret).update(body).digest("base64url");

export function sessionCookie(s: RunSession): string {
  const body = Buffer.from(JSON.stringify({ ...s, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${NAME}=${body}.${sign(body)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`;
}

export function readSession(req: Request): RunSession | null {
  const raw = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(NAME + "="));
  if (!raw) return null;
  const [body, sig] = raw.slice(NAME.length + 1).split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const v = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof v.exp !== "number" || v.exp < Date.now() || typeof v.run !== "string" || typeof v.code !== "string") return null;
    return { run: v.run, code: v.code, person: typeof v.person === "string" ? v.person : undefined };
  } catch {
    return null;
  }
}
