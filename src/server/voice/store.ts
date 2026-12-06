import "server-only";
import { env } from "@/server/env";
import { serviceRoleClient } from "@/server/supabase";

// Recordings of the fixed lines, in the private Supabase Storage bucket "voice".
// Only fixed lines are stored (the recorder sends them). Lines built from a person's
// answers are spoken live and never stored.
export type VoiceStore = {
  get(key: string): Promise<ArrayBuffer | null>;
  put(key: string, mp3: ArrayBuffer): Promise<void>;
  /** Is this line recorded? Answered from an index kept in memory, so a live line pays no storage round trip. */
  has(key: string): Promise<boolean>;
};

// The index of recorded keys, one folder (voice/model) at a time, refreshed every five minutes.
// A new recording shows up at the next refresh (or at once on the instance that made it).
const INDEX_MS = 5 * 60 * 1000;
const gi = globalThis as unknown as { __voiceIndex?: Map<string, { at: number; keys: Promise<Set<string>> }> };
const folderOf = (key: string) => key.slice(0, key.lastIndexOf("/"));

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
      const hit = (gi.__voiceIndex ||= new Map()).get(folderOf(key));
      if (hit) hit.keys.then((k: Set<string>) => k.add(key)).catch(() => {});
    },
    async has(key) {
      const idx = (gi.__voiceIndex ||= new Map()), folder = folderOf(key);
      let hit = idx.get(folder);
      if (!hit || Date.now() - hit.at > INDEX_MS) {
        const keys = (async () => {
          const out = new Set<string>();
          for (let offset = 0; ; offset += 1000) {
            const { data, error } = await bucket().list(folder, { limit: 1000, offset });
            if (error) throw new Error(error.message);
            for (const f of data || []) out.add(folder + "/" + f.name);
            if (!data || data.length < 1000) return out;
          }
        })();
        hit = { at: Date.now(), keys };
        idx.set(folder, hit);
        keys.catch(() => idx.delete(folder)); // a failed listing is retried on the next line
      }
      return (await hit.keys).has(key);
    },
  };
}
function memoryStore(): VoiceStore {
  const m = new Map<string, ArrayBuffer>();
  return { async get(k) { return m.get(k) ?? null; }, async put(k, v) { m.set(k, v); }, async has(k) { return m.has(k); } };
}
const g = globalThis as unknown as { __voiceMemory?: VoiceStore };
export function voiceStore(): VoiceStore {
  if (env.inviteStore === "memory") return (g.__voiceMemory ||= memoryStore());
  return supabaseStore();
}
