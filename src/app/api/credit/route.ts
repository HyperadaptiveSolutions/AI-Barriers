import { parseRequest } from "@/server/sorter/core.mjs";
import { creditAnswer } from "@/server/sorter/credit.mjs";
import { callModel } from "@/server/sorter/model";
import { sortRules, take } from "@/server/limits/core.mjs";
import { counter, visitorOf } from "@/server/limits/store";
import { readSession } from "@/server/session";
import { isAdmin } from "@/server/http";

// POST /api/credit  { topic, answer }  (same body as /api/sort)
//   200 { working: [...barrier keys] }   what the answer shows them doing well
//   400 { error } for a malformed request; 401 outside a run
// Any failure or a spend limit answers { working: [] }: the screen skips the
// credit beat and goes straight to the barriers. Never an error on screen (R7 spirit).
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const admin = await isAdmin(req);
  const s = admin ? null : readSession(req);
  if (!admin && !s) return json({ error: "no_session" }, 401);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const parsed = parseRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  if (s && !(await take(counter(), "credit", sortRules({ run: s.run, visitor: visitorOf(req) }))).ok) return json({ working: [] }, 200);
  return json(await creditAnswer(parsed, callModel), 200);
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
