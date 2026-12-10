export declare const CREDIT_SCHEMA: object;
export declare function buildCreditSystem(): string;
export declare function validateCredit(value: unknown): string[] | null;
export declare function creditAnswer(
  req: { topic: string; answer: string },
  callModel: (r: { system: string; user: string; schema: object }) => Promise<{ kind: "json"; value: unknown } | { kind: "refusal" } | { kind: "error"; message?: string }>
): Promise<{ working: string[] }>;
