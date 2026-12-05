export declare const BKEYS: string[];
export declare const MAX_ANSWER: number;
export declare const OUTPUT_SCHEMA: object;
export declare function parseRequest(body: unknown): { ok: true; topic: string; answer: string } | { ok: false; error: string };
export declare function buildSystem(): string;
export declare function buildUser(topic: string, answer: string): string;
export declare function validate(value: unknown): { result: "barriers"; barriers: string[] } | { result: "ask" } | null;
export declare function sortAnswer(
  req: { topic: string; answer: string },
  callModel: (r: { system: string; user: string }) => Promise<{ kind: "json"; value: unknown } | { kind: "refusal" } | { kind: "error"; message?: string }>
): Promise<{ result: "barriers"; barriers: string[] } | { result: "ask" } | { result: "fallback" }>;
