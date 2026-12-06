import { getEmail } from "@/server/resend";
import { isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Delivery status and text of one sent map email (I2 reads this). Admin only.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isAdmin(req)) return json({ error: "forbidden" }, 403);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "id" }, 400);
  const email = await getEmail(id);
  return email ? json({ email }) : json({ error: "not found" }, 404);
}
