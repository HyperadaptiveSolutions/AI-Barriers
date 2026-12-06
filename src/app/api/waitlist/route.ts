import { joinWaitlist } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { body, json } from "@/server/http";
import { take, waitlistRules } from "@/server/limits/core.mjs";
import { counter, visitorOf } from "@/server/limits/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body(req);
  // Over the limit: say yes and store nothing, so a script learns nothing.
  if (!(await take(counter(), "waitlist", waitlistRules(visitorOf(req)))).ok) return json({ ok: true });
  return json(await joinWaitlist(store(), b?.email));
}
