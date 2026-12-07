import { keyFor, parseRecord } from "@/server/voice/core.mjs";
import { synth } from "@/server/voice/eleven";
import { voiceStore } from "@/server/voice/store";
import { body, isAdmin, json } from "@/server/http";
import { env } from "@/server/env";

// POST /api/admin/voice/record { texts: [up to 10 fixed lines], dry?: true }
// Records each line with the studio model unless it is already recorded. dry: count only.
// Called by scripts/record-voice.mjs, which collects the fixed lines by walking the paths.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  if (!(await isAdmin(req))) return json({ error: "forbidden" }, 403);
  const b = await body(req);
  const p = parseRecord(b);
  if (!p.ok) return json({ error: p.error }, 400);
  const out = { model: env.voiceStudioModel, voice: env.voiceId, recorded: 0, already: 0, failed: 0, chars: 0 };
  for (const text of p.texts) {
    const key = keyFor(env.voiceId, env.voiceStudioModel, text);
    if (await voiceStore().get(key).catch(() => null)) { out.already++; continue; }
    if (b?.dry === true) { out.chars += text.length; continue; }
    const r = await synth(text, env.voiceStudioModel, { stream: false, fallback: false });
    if (!r) { out.failed++; continue; }
    await voiceStore().put(key, await r.arrayBuffer());
    out.recorded++; out.chars += text.length;
  }
  return json(out);
}
