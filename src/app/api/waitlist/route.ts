import { joinWaitlist } from "@/server/invites/core.mjs";
import { store } from "@/server/invites/store";
import { body, json } from "@/server/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body(req);
  return json(await joinWaitlist(store(), b?.email));
}
