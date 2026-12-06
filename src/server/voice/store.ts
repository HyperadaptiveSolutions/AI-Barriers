import "server-only";
import { env } from "@/server/env";
import { serviceRoleClient } from "@/server/supabase";

// Recordings of the fixed lines, in the private Supabase Storage bucket "voice".
// Only fixed lines are stored (the recorder sends them). Lines built from a person's
// answers are spoken live and never stored.
export type VoiceStore = { get(key: string): Promise<ArrayBuffer | null>; put(key: string, mp3: ArrayBuffer): Promise<void> };

function supabaseStore(): VoiceStore {
  const bucket = () => serviceRoleClient().storage.from("voice");
  return {
    async get(key) {
      const { data, error } = await bucket().download(key);
      return error || !data ? null : await data.arrayBuffer();
    },
    async put(key, mp3) {
      const { error } = await bucket().upload(key, mp3, { contentType: "audio/mpeg", upsert: true });
      if (error) throw new Error(error.message);
    },
  };
}
function memoryStore(): VoiceStore {
  const m = new Map<string, ArrayBuffer>();
  return { async get(k) { return m.get(k) ?? null; }, async put(k, v) { m.set(k, v); } };
}
const g = globalThis as unknown as { __voiceMemory?: VoiceStore };
export function voiceStore(): VoiceStore {
  if (env.inviteStore === "memory") return (g.__voiceMemory ||= memoryStore());
  return supabaseStore();
}
