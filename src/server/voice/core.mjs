// Phase 5 voice: pure logic, shared by /api/tts, the record route and the rule tests.
import { createHash } from "node:crypto";

/** Melissa's clone in ElevenLabs ("Melissa Clone", chosen by her Dec 6). Flippable with VOICE_ID. */
export const DEFAULT_VOICE = "KuFcUre8cJvblz9CHKun";
/** Lines built from their answers. Melissa, Dec 6: Flash sounded too different from the recordings, so v4 Turbo. */
export const DEFAULT_LIVE_MODEL = "eleven_v4_turbo";
/** Fixed lines, recorded once: ElevenLabs' current top model. Melissa confirms by ear. */
export const DEFAULT_STUDIO_MODEL = "eleven_v4";
export const FALLBACK_MODEL = "eleven_flash_v2_5";
export const MAX_CHARS = 1900; // the engine already truncates speak() to 1900

/** The text a line is spoken and stored under. Same rule for the recorder and the live route. */
export function cleanText(v) {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
  return t && t !== "…" ? t : null;
}

/** Where a recording lives in the private "voice" bucket. Voice and model are in the path,
 *  so a new voice or model never plays an old recording. */
export function keyFor(voice, model, text) {
  return `${voice}/${model}/${createHash("sha256").update(text).digest("hex")}.mp3`;
}

/** Live speech costs ElevenLabs characters, so it is capped like the sorter. */
export const ttsRules = ({ run, visitor }) => [
  { key: "run:" + run, limit: 150, windowMin: 1440 },
  ...(visitor ? [{ key: "visitor:" + visitor, limit: 400, windowMin: 60 }] : []),
  { key: "all", limit: 6000, windowMin: 1440 },
];

/** The record route takes a short batch, so one call stays well inside a function's time limit. */
export function parseRecord(body) {
  const list = body && Array.isArray(body.texts) ? body.texts : null;
  if (!list || list.length === 0 || list.length > 10) return { ok: false, error: "texts must be 1 to 10 strings" };
  const texts = [...new Set(list.map(cleanText).filter(Boolean))];
  return texts.length ? { ok: true, texts } : { ok: false, error: "no speakable text" };
}

/** The ElevenLabs request for one line. */
/** Recordings at full quality; live lines smaller, so the first audio arrives sooner. */
export const STUDIO_FORMAT = "mp3_44100_128";
export const LIVE_FORMAT = "mp3_22050_32";
export function elevenRequest({ apiKey, voice, model, text, stream, format = STUDIO_FORMAT }) {
  return {
    url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}${stream ? "/stream" : ""}?output_format=${format}`,
    init: {
      method: "POST",
      headers: { "xi-api-key": apiKey, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: model }),
    },
  };
}
