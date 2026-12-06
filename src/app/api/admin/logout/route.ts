import { clearAdminCookie } from "@/server/admin/core.mjs";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";
export async function POST(): Promise<Response> {
  return json({ ok: true }, 200, { "set-cookie": clearAdminCookie(process.env.NODE_ENV === "production") });
}
