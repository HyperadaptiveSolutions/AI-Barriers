import { parseRequest } from "@/server/sorter/core.mjs";
import { readAnswer, EMPTY_READ } from "@/server/sorter/read.mjs";
import { callModel } from "@/server/sorter/model";
import { sortRules, take } from "@/server/limits/core.mjs";
import { counter, visitorOf } from "@/server/limits/store";
import { readSession } from "@/server/session";
import { isAdmin } from "@/server/http";
import BANS from "../../../../scripts/lib/content-bans.json";

// POST /api/read  { topic, answer }  (same body as /api/sort)
//   200 { substance, gist, reflection, phrases: { <barrier key>: "their exact words" } }
//   400 { error } for a malformed request; 401 outside a run
// Any failure or a spend limit answers the empty read: the screen shows their
// own words, as before this call existed. Never an error on screen (R7 spirit).
// R4 exception (Melissa, Dec 11): "reflection" is model-written, checked here
// against the content bans, and shown only on the read screen.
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
  if (s && !(await take(counter(), "read", sortRules({ run: s.run, visitor: visitorOf(req) }))).ok) return json(EMPTY_READ, 200);
  return json(await readAnswer(parsed, callModel, BANS), 200);
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
