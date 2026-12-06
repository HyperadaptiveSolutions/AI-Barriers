import { cleanText, keyFor, ttsRules } from "@/server/voice/core.mjs";
import { synth } from "@/server/voice/eleven";
import { voiceStore } from "@/server/voice/store";
import { take } from "@/server/limits/core.mjs";
import { counter, visitorOf } from "@/server/limits/store";
import { readSession } from "@/server/session";
import { body, isAdmin, json } from "@/server/http";
import { env } from "@/server/env";

// POST /api/tts { text }  ->  audio/mpeg
// Phase 5 (R7). A fixed line plays its studio recording; anything else is spoken live and not stored.
//   401 outside a run (the admin header is let through), 400 no speakable text,
//   429 over a spend limit, 502 ElevenLabs failed. The page treats every non-200 as "stay in text".
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const t0 = Date.now();
  const admin = isAdmin(req);
  const s = admin ? null : readSession(req);
  if (!admin && !s) return json({ error: "no_session" }, 401);
  const text = cleanText((await body(req))?.text);
  if (!text) return json({ error: "no speakable text" }, 400);

  // The recording lookup and the spend check run together: both are round trips, and J1 allows one second.
  // (A recorded line is counted too. It costs nothing, and a run speaks far fewer lines than its limit.)
  const [recorded, allowed] = await Promise.all([
    voiceStore().get(keyFor(env.voiceId, env.voiceStudioModel, text)).catch(() => null),
    s ? take(counter(), "tts", ttsRules({ run: s.run, visitor: visitorOf(req) })).then((r) => r.ok) : Promise.resolve(true),
  ]);
  console.log(`tts: lookup+limit ${Date.now() - t0} ms, ${recorded ? "recorded" : "live"}`);
  if (recorded) return audio(recorded, "recorded", "private, max-age=86400");
  if (!allowed) return json({ error: "limit" }, 429);
  const live = await synth(text, env.voiceLiveModel, { stream: true, fallback: true });
  console.log(`tts: first byte from ElevenLabs at ${Date.now() - t0} ms`);
  if (!live) return json({ error: "voice_unavailable" }, 502);
  return audio(live.body!, "live", "no-store");
}

function audio(b: BodyInit, source: string, cache: string): Response {
  return new Response(b, { status: 200, headers: { "content-type": "audio/mpeg", "cache-control": cache, "x-voice-source": source } });
}
