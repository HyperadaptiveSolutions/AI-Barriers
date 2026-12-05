import { setShowName } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { readSession } from "@/server/session";
import { body, json } from "@/server/http";

export const dynamic = "force-dynamic";

// The inviter's yes or no, on the map screen, to showing their first name to the people they invite.
export async function POST(req: Request) {
  const s = readSession(req);
  if (!s?.person) return json({ ok: false, reason: "no_session" }, 401);
  const b = await body(req);
  return json(await setShowName(store(), s.person, b?.show));
}
