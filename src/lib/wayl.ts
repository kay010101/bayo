import { createHmac, timingSafeEqual } from "node:crypto";

// Wayl API — https://api.thewayl.com (token per merchant in X-WAYL-AUTHENTICATION)
const BASE = "https://api.thewayl.com";

export type WaylLineItem = { label: string; amount: number; type: "increase" | "decrease" };

/**
 * Creates a payment link. On failure `error` is a short, language-neutral code ("Wayl 401", "Wayl timeout")
 * that is safe to show a customer; Wayl's own message is only logged on the server.
 */
export async function createWaylLink(opts: {
  token: string;
  env: "test" | "live";
  referenceId: string;
  total: number;
  lineItem: WaylLineItem[];
  webhookUrl: string;
  webhookSecret: string;
  redirectionUrl: string;
}): Promise<{ url: string } | { error: string }> {
  try {
    const res = await fetch(`${BASE}/api/v1/links`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-WAYL-AUTHENTICATION": opts.token },
      body: JSON.stringify({
        env: opts.env,
        referenceId: opts.referenceId,
        total: opts.total,
        currency: "IQD",
        customParameter: "",
        lineItem: opts.lineItem,
        webhookUrl: opts.webhookUrl,
        webhookSecret: opts.webhookSecret,
        redirectionUrl: opts.redirectionUrl,
      }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as { data?: { url?: unknown }; message?: unknown };
    const url = body?.data?.url;
    if (!res.ok || typeof url !== "string" || !/^https:\/\//i.test(url)) {
      console.error("wayl link failed:", res.status, String(body?.message ?? "").slice(0, 200));
      return { error: `Wayl ${res.status}` };
    }
    return { url };
  } catch (err) {
    const timeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    console.error("wayl link error:", timeout ? "timeout" : err instanceof Error ? err.message : "unknown");
    return { error: timeout ? "Wayl timeout" : "Wayl network" };
  }
}

/** Verifies x-wayl-signature-256 = hex(HMAC-SHA256(rawBody, secret)) in constant time. */
export function verifyWaylSignature(rawBody: string, signature: string | null, secret: string) {
  if (!signature || !secret) return false;
  const given = signature.trim().replace(/^sha256=/i, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(given)) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const b = Buffer.from(given, "hex");
  return b.length === expected.length && timingSafeEqual(expected, b);
}
