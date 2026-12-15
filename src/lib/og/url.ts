/**
 * Share-card URLs for page metadata (openGraph.images / twitter.images). Pure: safe to import anywhere.
 * `v` changes when what the card shows changes, so WhatsApp/Facebook (which cache by URL) fetch the new card.
 */
import { createHash } from "node:crypto";

export const OG_SIZE = { width: 1200, height: 630 } as const;

export function ogImageUrl(kind: "p" | "s", key: string, parts: unknown[] = []): string {
  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  const v = createHash("sha1").update(JSON.stringify(parts)).digest("base64url").slice(0, 10);
  return `${base}/og/${kind}/${encodeURIComponent(key)}.png${parts.length ? `?v=${v}` : ""}`;
}
