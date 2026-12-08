export type Lead = { first_name: string; last_name: string; org: string; email: string; barriers: string[]; start_with: string; first_move: string; map_text: string };
export const BOOK_URL: string;
export const FROM: string;
export function subjectFor(l: Lead): string;
export const STRUCTURES: string[];
export function normalizeLead(b: unknown): { ok: true; lead: Lead } | { ok: false; reason: string };
export function sendable(email: string): boolean;
export function bookingUrl(l?: Partial<Lead>): string;
export function mapEmail(l: Lead, o?: { invites?: (string | { url: string; expires_at: string | null })[]; pdf?: boolean }): { from: string; to: string[]; subject: string; text: string; html: string };
