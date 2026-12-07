import { parseRequest, sortAnswer } from "@/server/sorter/core.mjs";
import { callModel } from "@/server/sorter/model";
import { sortRules, take } from "@/server/limits/core.mjs";
import { counter, visitorOf } from "@/server/limits/store";
import { readSession } from "@/server/session";
import { isAdmin } from "@/server/http";

// POST /api/sort  { topic: "rollout" | "roi" | "strategy", answer: string }
//   200 { result: "barriers", barriers: [...] } | { result: "ask" } | { result: "fallback" }
//   400 { error } for a malformed request
//   401 { error: "no_session" } outside a run (the admin header is let through, for the golden test)
// Spend limits: over a limit, the answer is "fallback", so the screen offers the three typical answers (R3).
// The screen shows whatever comes back for the executive to confirm (R2).
// "fallback" means the screen offers the topic's three typical answers (R3).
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
  if (s && !(await take(counter(), "sort", sortRules({ run: s.run, visitor: visitorOf(req) }))).ok) return json({ result: "fallback" }, 200);
  const result = await sortAnswer(parsed, callModel);
  return json(result, 200);
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
  });
}
