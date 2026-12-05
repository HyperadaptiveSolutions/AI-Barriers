import type { InviteStore } from "./types";
type Refused = { ok: false; reason: string };
export const TTL_DAYS: number;
export function startRun(store: InviteStore, raw: unknown, now?: number): Promise<{ ok: true; code: string; runId: string; inviter: string | null } | Refused>;
export function completeRun(store: InviteStore, a: { runId?: unknown; code: unknown; firstName: unknown; email: unknown }, now?: number): Promise<{ ok: true; personId: string; codes: string[] } | Refused>;
export function setShowName(store: InviteStore, personId: unknown, show: unknown): Promise<{ ok: true } | Refused>;
export function joinWaitlist(store: InviteStore, email: unknown, now?: number): Promise<{ ok: true } | Refused>;
export function issueCodes(store: InviteStore, count: unknown, now?: number): Promise<{ ok: true; codes: string[] } | Refused>;
