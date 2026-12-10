import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/server/env";
import { OUTPUT_SCHEMA } from "./core.mjs";

// The one place the sorter talks to Anthropic. Pattern copied from
// terrain-read's scoring client (src/server/scoring/client.ts): structured
// output, stop_reason checked before content is read, every failure returned
// as a value so core.mjs can retry once and then fall back.

export type ModelReply =
  | { kind: "json"; value: unknown }
  | { kind: "refusal" }
  | { kind: "error"; message: string };

let client: Anthropic | null = null;
const sdk = () => (client ??= new Anthropic({ apiKey: env.anthropicApiKey, maxRetries: 1, timeout: 20_000 }));

export async function callModel({ system, user, schema = OUTPUT_SCHEMA }: { system: string; user: string; schema?: object }): Promise<ModelReply> {
  try {
    const response = await sdk().messages.create({
      model: env.sorterModel,
      // Thinking cannot be turned off on Opus 5.5 and it counts against this cap,
      // so leave room; the JSON itself is a few dozen tokens.
      max_tokens: 4000,
      output_config: {
        effort: env.sorterEffort,
        format: { type: "json_schema", schema: schema as unknown as Record<string, unknown> }
      },
      system,
      messages: [{ role: "user", content: user }]
    });
    if (response.stop_reason === "refusal") return { kind: "refusal" };
    if (response.stop_reason === "max_tokens") return { kind: "error", message: "truncated at max_tokens" };
    const text = response.content.find((b): b is Anthropic.TextBlock => b.type === "text")?.text;
    if (!text) return { kind: "error", message: "no text block" };
    try {
      return { kind: "json", value: JSON.parse(text) };
    } catch {
      return { kind: "error", message: "reply was not JSON" };
    }
  } catch (e) {
    return { kind: "error", message: e instanceof Error ? e.message : "model call failed" };
  }
}
