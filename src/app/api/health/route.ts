import { env } from "@/server/env";

// GET /api/health
//   200: { ok: true, commit: <sha or null>, payments: <true when Stripe is configured> }
// The commit lets anyone match a running deploy to the commit it came from.
// Later phases add a database round trip here, as terrain-read does.
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return new Response(JSON.stringify({ ok: true, commit: env.commit, payments: env.paymentsOn }), {
    status: 200,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
  });
}
