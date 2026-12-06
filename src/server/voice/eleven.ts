import "server-only";
import { env } from "@/server/env";
import { elevenRequest, FALLBACK_MODEL, LIVE_FORMAT, STUDIO_FORMAT } from "./core.mjs";

/** One line from ElevenLabs. stream: the body starts arriving before the line is finished.
 *  A missing ELEVENLABS_API_KEY is not a build failure: R7 says voice drops to text, so the app runs silent.
 *  fallback: a failure on another model retries once on Flash, so a bad VOICE_LIVE_MODEL never silences the app. */
export async function synth(text: string, model: string, o: { stream: boolean; fallback: boolean }): Promise<Response | null> {
  const stream = o.stream;
  for (const m of !o.fallback || model === FALLBACK_MODEL ? [model] : [model, FALLBACK_MODEL]) {
    try {
      const { url, init } = elevenRequest({ apiKey: env.elevenLabsApiKey, voice: env.voiceId, model: m, text, stream, format: stream ? LIVE_FORMAT : STUDIO_FORMAT });
      const r = await fetch(url, init);
      if (r.ok && r.body) return r;
      console.error("voice: ElevenLabs", m, r.status, (await r.text().catch(() => "")).slice(0, 200));
    } catch (e) {
      console.error("voice: ElevenLabs", m, String(e));
    }
  }
  return null;
}
