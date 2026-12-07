import { store } from "@/server/invites/store";
import { isAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "id" }, 400);
  const person = await store().getPerson(id);
  return person ? json({ person }) : json({ error: "not found" }, 404);
}
