import { createHmac, timingSafeEqual } from "node:crypto";

// Wayl API — https://api.thewayl.com (token per merchant in X-WAYL-AUTHENTICATION)
const BASE = "https://api.thewayl.com";

export type WaylLineItem = { label: string; amount: number; type: "increase" | "decrease" };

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
    });
    const body = await res.json().catch(() => ({}));
    const url = body?.data?.url;
    if (!res.ok || !url) return { error: body?.message ?? `Wayl رجّع خطأ ${res.status}` };
    return { url };
  } catch {
    return { error: "ما قدرنا نتصل بـ Wayl" };
  }
}

/** Verifies x-wayl-signature-256 = hex(HMAC-SHA256(rawBody, secret)) in constant time. */
export function verifyWaylSignature(rawBody: string, signature: string | null, secret: string) {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.replace(/^sha256=/, ""));
  return a.length === b.length && timingSafeEqual(a, b);
}
