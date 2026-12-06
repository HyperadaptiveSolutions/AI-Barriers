import { parseMap, renderMapPdf } from "@/server/map/pdf.mjs";
import { readSession } from "@/server/session";
import { body, json } from "@/server/http";

// POST /api/map/pdf { map fields }  ->  application/pdf (Melissa's ending, Dec 6)
// Only for someone who reached the map in this browser (the run cookie carries a person).
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const s = readSession(req);
  if (!s?.person) return json({ ok: false, reason: "no_session" }, 401);
  const p = parseMap(await body(req));
  if (!p.ok) return json(p, 400);
  const pdf = await renderMapPdf(p.map);
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="roi-map.pdf"', "cache-control": "no-store" } });
}
