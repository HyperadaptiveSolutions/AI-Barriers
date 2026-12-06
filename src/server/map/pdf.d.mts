export type MapPdf = Record<string, unknown>;
export declare function parseMap(b: unknown): { ok: true; map: MapPdf } | { ok: false; reason: string };
export declare function renderMapPdf(m: MapPdf): Promise<Buffer>;
