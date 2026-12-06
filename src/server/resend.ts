import "server-only";
import { env } from "@/server/env";

// Resend over its REST API. The key is read here and nowhere else.
const API = "https://api.resend.com";
const headers = () => ({ authorization: `Bearer ${env.resendApiKey}`, "content-type": "application/json" });

export async function sendEmail(msg: { from: string; to: string[]; subject: string; text: string; html: string; reply_to?: string }): Promise<{ id: string } | { error: string }> {
  const res = await fetch(`${API}/emails`, { method: "POST", headers: headers(), body: JSON.stringify(msg) });
  const j = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  return res.ok && j.id ? { id: j.id } : { error: `${res.status} ${j.message || ""}`.trim() };
}

export async function getEmail(id: string): Promise<{ last_event: string; text: string; created_at: string } | null> {
  const res = await fetch(`${API}/emails/${encodeURIComponent(id)}`, { headers: headers() });
  if (!res.ok) return null;
  const j = (await res.json()) as { last_event?: string; text?: string; created_at?: string };
  return { last_event: j.last_event || "", text: j.text || "", created_at: j.created_at || "" };
}
