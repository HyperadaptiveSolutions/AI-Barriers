import { voiceStore } from "@/server/voice/store";
import { json } from "@/server/http";

// GET /api/voice/<voice>/<model>/<sha256>.mp3  ->  a recorded fixed line (R7).
// The path is the hash of the line, so its bytes never change: the edge may cache it for a year.
// Only fixed lines are stored (participant answers are never recorded), so the file is public copy.
export const dynamic = "force-dynamic";
const KEY = /^[A-Za-z0-9]{8,40}\/[a-z0-9_]{3,40}\/[0-9a-f]{64}\.mp3$/;

export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }): Promise<Response> {
  const key = (await ctx.params).key.join("/");
  if (!KEY.test(key)) return json({ error: "not_found" }, 404);
  const mp3 = await voiceStore().get(key).catch(() => null);
  if (!mp3) return new Response(JSON.stringify({ error: "not_found" }), { status: 404, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  const forever = "public, max-age=31536000, immutable";
  return new Response(mp3, { status: 200, headers: { "content-type": "audio/mpeg", "cache-control": forever, "cdn-cache-control": forever, "x-voice-source": "recorded" } });
}
