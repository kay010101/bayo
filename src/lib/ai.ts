/**
 * Minimal Anthropic Messages API client (plain fetch, no SDK).
 * Env: ANTHROPIC_API_KEY (required; the feature hides itself without it), ANTHROPIC_MODEL (optional).
 * The key is only ever sent in the x-api-key header: never log it, never put it in an error message.
 */

const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";
const DEFAULT_MODEL = "claude-haiku-5-5";
const TIMEOUT_MS = 20_000;

export type AiTextBlock = { type: "text"; text: string };
export type AiImageBlock = {
  type: "image";
  source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string };
};
export type AiContent = AiTextBlock | AiImageBlock;

/** Why a call failed, without anything secret in it. */
export class AiError extends Error {
  constructor(
    public readonly kind: "disabled" | "timeout" | "http" | "empty" | "network",
    public readonly status?: number,
  ) {
    super(`ai: ${kind}${status ? ` ${status}` : ""}`);
    this.name = "AiError";
  }
}

export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/** One user turn in, plain text out (all text blocks of the reply joined). */
export async function aiComplete(opts: {
  system: string;
  content: AiContent[];
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AiError("disabled");
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;

  let res: Response;
  try {
    res = await fetch(API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": API_VERSION,
      },
      body: JSON.stringify({
        model,
        max_tokens: opts.maxTokens ?? 500,
        temperature: opts.temperature ?? 0.6,
        system: opts.system,
        messages: [{ role: "user", content: opts.content }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    const name = (e as { name?: string })?.name;
    throw new AiError(name === "TimeoutError" || name === "AbortError" ? "timeout" : "network");
  }

  if (!res.ok) {
    // Status only: the body may echo request details and is not needed to act on the failure.
    await res.body?.cancel().catch(() => {});
    console.error(`[ai] Anthropic API responded ${res.status} (model ${model})`);
    throw new AiError("http", res.status);
  }

  let data: { content?: { type?: string; text?: string }[] };
  try {
    data = await res.json();
  } catch {
    throw new AiError("empty");
  }
  const text = (data.content ?? [])
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("\n")
    .trim();
  if (!text) throw new AiError("empty");
  return text;
}
