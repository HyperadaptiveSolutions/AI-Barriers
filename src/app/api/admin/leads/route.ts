import { leads } from "@/server/leads/store";
import { isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// The latest lead for one email address (I1 reads this). Admin only.
export async function GET(req: Request) {
  if (!isAdmin(req)) return json({ error: "forbidden" }, 403);
  const email = new URL(req.url).searchParams.get("email") || "";
  if (!email || email.length > 200) return json({ error: "email" }, 400);
  return json({ lead: await leads().latestFor(email) });
}
