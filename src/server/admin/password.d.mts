export const MIN_LENGTH: number; export const MAX_LENGTH: number; export const LINK_MINUTES: number; export const EMAILS_PER_HOUR: number;
export type PasswordRow = { hash: string; version: number; updated_at: string };
export type AuthStore = {
  getPassword(): Promise<PasswordRow | null>;
  setPassword(hash: string, at: string): Promise<void>;
  insertReset(row: { token_hash: string; created_at: string; expires_at: string }): Promise<void>;
  useReset(hash: string, at: string): Promise<"ok" | "used" | "expired" | "unknown">;
};
type Counter = { count(bucket: string, key: string, since: string): Promise<number>; add(bucket: string, key: string, at: string): Promise<void> };
export function hashPassword(pw: string): Promise<string>;
export function verifyPassword(pw: unknown, stored: unknown): Promise<boolean>;
export function requestReset(store: AuthStore, counter: Counter, a: { adminEmail: string | null | undefined; origin: string }, now?: number): Promise<{ ok: true; email: { from: string; to: string[]; subject: string; text: string; html: string } } | { ok: false; reason: "no_admin_email" | "limit" }>;
export function completeReset(store: AuthStore, a: { token: unknown; password: unknown; again: unknown }, now?: number): Promise<{ ok: true } | { ok: false; reason: string }>;
export function memoryAuthStore(): AuthStore & { _hash(): string | null };
