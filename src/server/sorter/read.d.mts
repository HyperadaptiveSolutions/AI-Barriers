export type Read = { substance: boolean; gist: string; reflection: string; phrases: Record<string, string> };
type Bans = { words?: { pattern: string; flags: string }[]; names?: string[] };
export declare const READ_SCHEMA: object;
export declare const EMPTY_READ: Read;
export declare const MAX_REFLECTION: number;
export declare function buildReadSystem(): string;
export declare function verbatim(answer: string, piece: unknown, max: number): string;
export declare function reflectionOk(text: unknown, bans: Bans): boolean;
export declare function validateRead(value: unknown, answer: string, bans: Bans): Read | null;
export declare function readAnswer(
  req: { topic: string; answer: string },
  callModel: (r: { system: string; user: string; schema: object }) => Promise<{ kind: "json"; value: unknown } | { kind: "refusal" } | { kind: "error"; message?: string }>,
  bans: Bans
): Promise<Read>;
