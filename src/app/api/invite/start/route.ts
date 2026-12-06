import { createHmac } from "node:crypto";
import { guardedStart } from "@/server/invites/core.mjs";
import { env } from "@/server/env";
import { store } from "@/server/invites/store";
import { sessionCookie } from "@/server/session";
import { body, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Session start: check the code, open a run, set the run cookie. Does not spend the code.
// Limits guessing: 20 refused codes per visitor per 15 minutes.
export async function POST(req: Request) {
  const b = await body(req);
  // The visitor is a keyed hash of their IP: enough to count guesses, never the address itself.
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  const visitor = ip ? createHmac("sha256", env.sessionSecret).update("ip:" + ip).digest("base64url").slice(0, 32) : null;
  const r = await guardedStart(store(), b?.code, visitor, Date.now(), { allowDev: env.allowDevCode });
  if (!r.ok) return json(r);
  return json({ ok: true, inviter: r.inviter }, 200, { "set-cookie": sessionCookie({ run: r.runId, code: r.code }) });
}
