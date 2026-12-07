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

// GET /api/tts: a warm-up the page sends on load. It loads the index of recorded lines into this
// instance and answers 204 with nothing in it. No session needed; it reveals nothing.
export async function GET(): Promise<Response> {
  await voiceStore().has(keyFor(env.voiceId, env.voiceStudioModel, "warm")).catch(() => false);
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request): Promise<Response> {
  const t0 = Date.now();
  const admin = await isAdmin(req);
  const s = admin ? null : readSession(req);
  if (!admin && !s) return json({ error: "no_session" }, 401);
  const text = cleanText((await body(req))?.text);
  if (!text) return json({ error: "no speakable text" }, 400);

  // A recorded line redirects to its content-addressed URL, which Vercel's edge caches for a year:
  // no storage round trip, and no spend check (a recording costs nothing). The index is in memory.
  const key = keyFor(env.voiceId, env.voiceStudioModel, text);
  const recorded = await voiceStore().has(key).catch(() => false);
  console.log(`tts: index ${Date.now() - t0} ms, ${recorded ? "recorded" : "live"}`);
  if (recorded) return new Response(null, { status: 303, headers: { location: "/api/voice/" + key, "cache-control": "no-store" } });
  // Live speech costs ElevenLabs characters: the spend check comes first.
  if (s && !(await take(counter(), "tts", ttsRules({ run: s.run, visitor: visitorOf(req) }))).ok) return json({ error: "limit" }, 429);
  const live = await synth(text, env.voiceLiveModel, { stream: true, fallback: true });
  console.log(`tts: first byte from ElevenLabs at ${Date.now() - t0} ms`);
  if (!live) return json({ error: "voice_unavailable" }, 502);
  return audio(live.body!, "live", "no-store");
}

function audio(b: BodyInit, source: string, cache: string): Response {
  // source is "live" here; recorded lines come from /api/voice/[...key].
  return new Response(b, { status: 200, headers: { "content-type": "audio/mpeg", "cache-control": cache, "x-voice-source": source } });
}
