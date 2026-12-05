import { parseRequest, sortAnswer } from "@/server/sorter/core.mjs";
import { callModel } from "@/server/sorter/model";

// POST /api/sort  { topic: "rollout" | "roi" | "strategy", answer: string }
//   200 { result: "barriers", barriers: [...] } | { result: "ask" } | { result: "fallback" }
//   400 { error } for a malformed request
// The screen shows whatever comes back for the executive to confirm (R2).
// "fallback" means the screen offers the topic's three typical answers (R3).
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const parsed = parseRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const result = await sortAnswer(parsed, callModel);
  return json(result, 200);
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
  });
}
