import { sql } from "@/lib/db";

/**
 * Merchant domains as Netlify domain aliases on Bayo's site, so Netlify routes them to us and issues their TLS
 * certificate (Let's Encrypt, automatic once the DNS points to Netlify).
 *
 * Env (both needed; without them custom domains stop at "waiting for the admin" and an admin adds the alias by hand
 * in Netlify → Domain management → Add domain alias):
 *   NETLIFY_API_TOKEN  a personal access token of a member of the team that owns the site
 *   NETLIFY_SITE_ID    the site's API ID (Site configuration → General → Site details)
 * The token is only ever sent in the Authorization header; it is never logged or returned.
 *
 * API: GET /api/v1/sites/{site_id} → { domain_aliases: string[] }; PATCH the same path with { domain_aliases } replaces
 * the whole list, so every change is read-modify-write under a Postgres advisory lock (two merchants connecting at the
 * same moment must not drop each other's alias). POST /api/v1/sites/{site_id}/ssl asks Netlify to (re)provision the
 * certificate right away instead of waiting for its own retry.
 * Netlify recommends at most 50 aliases per site and refuses more than 100: past ALIAS_LIMIT we stop and report "limit".
 */

const API = "https://api.netlify.com/api/v1";
export const ALIAS_LIMIT = 90;

export type NetlifyResult = { ok: true } | { ok: false; code: "unconfigured" | "limit" | "rejected" | "failed" };

function creds(): { token: string; site: string } | null {
  const token = process.env.NETLIFY_API_TOKEN?.trim();
  const site = process.env.NETLIFY_SITE_ID?.trim();
  return token && site ? { token, site } : null;
}

/** True when settings can add the alias by itself. */
export function netlifyConfigured(): boolean {
  return creds() !== null;
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const c = creds();
  if (!c) throw new Error("netlify unconfigured");
  return fetch(`${API}/sites/${encodeURIComponent(c.site)}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

async function readAliases(): Promise<string[] | null> {
  const res = await call("");
  if (!res.ok) {
    console.error(`[netlify-domains] GET site failed: HTTP ${res.status}`);
    return null;
  }
  const site = (await res.json()) as { domain_aliases?: unknown };
  return Array.isArray(site.domain_aliases) ? site.domain_aliases.filter((x): x is string => typeof x === "string") : [];
}

async function writeAliases(list: string[]): Promise<NetlifyResult> {
  const res = await call("", { method: "PATCH", body: JSON.stringify({ domain_aliases: list }) });
  if (res.ok) return { ok: true };
  // 422: Netlify refused a name (already on another Netlify site/team, or needs a TXT ownership check).
  console.error(`[netlify-domains] PATCH aliases failed: HTTP ${res.status}`);
  return { ok: false, code: res.status === 422 || res.status === 400 ? "rejected" : "failed" };
}

/** Read-modify-write of the alias list, one at a time across all server instances. */
async function changeAliases(change: (current: string[]) => string[] | "limit"): Promise<NetlifyResult> {
  if (!netlifyConfigured()) return { ok: false, code: "unconfigured" };
  try {
    return await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('bayo:netlify-domain-aliases'))`;
      const current = await readAliases();
      if (!current) return { ok: false, code: "failed" } as const;
      const next = change(current);
      if (next === "limit") return { ok: false, code: "limit" } as const;
      const same = next.length === current.length && next.every((h) => current.includes(h));
      return same ? ({ ok: true } as const) : writeAliases(next);
    });
  } catch {
    console.error("[netlify-domains] alias change failed (network or database)");
    return { ok: false, code: "failed" };
  }
}

/** Add these hosts as aliases (already-present ones are kept as they are). */
export function addDomainAliases(hosts: string[]): Promise<NetlifyResult> {
  const want = [...new Set(hosts.map((h) => h.toLowerCase()))];
  return changeAliases((current) => {
    const have = new Set(current.map((h) => h.toLowerCase()));
    const add = want.filter((h) => !have.has(h));
    if (current.length + add.length > ALIAS_LIMIT) return "limit";
    return [...current, ...add];
  });
}

/** Remove these hosts from the aliases (missing ones are ignored). */
export function removeDomainAliases(hosts: string[]): Promise<NetlifyResult> {
  const drop = new Set(hosts.map((h) => h.toLowerCase()));
  return changeAliases((current) => current.filter((h) => !drop.has(h.toLowerCase())));
}

/** Ask Netlify to provision/renew the certificate now. Best effort: Netlify also retries on its own. */
export async function requestCertificate(): Promise<void> {
  if (!netlifyConfigured()) return;
  try {
    const res = await call("/ssl", { method: "POST" });
    if (!res.ok && res.status !== 422) console.error(`[netlify-domains] certificate request: HTTP ${res.status}`);
  } catch {
    console.error("[netlify-domains] certificate request failed (network)");
  }
}
