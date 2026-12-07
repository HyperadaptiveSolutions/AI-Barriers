import { store } from "@/server/invites/store";
import { isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Admin panel: the newest invite requests from the landing page.
export async function GET(req: Request) {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  return json({ requests: await store().listWaitlist(500) });
}
