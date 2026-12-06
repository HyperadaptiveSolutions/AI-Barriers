export type Rule = { key: string; limit: number; windowMin: number };
export type Counter = { count(bucket: string, key: string, since: string): Promise<number>; add(bucket: string, key: string, at: string): Promise<void> };
export function sortRules(a: { run: string; visitor: string | null }): Rule[];
export function emailRules(cap?: number): Rule[];
export function waitlistRules(visitor: string | null): Rule[];
export function take(store: Counter, bucket: string, rules: Rule[], now?: number): Promise<{ ok: true } | { ok: false; key: string }>;
export function memoryCounter(): Counter;
