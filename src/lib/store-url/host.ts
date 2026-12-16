/**
 * Host-name rules for store domains. Pure and dependency-free: src/proxy.ts imports it (on Netlify the proxy runs as an
 * edge function), and so do the settings actions and qa/domain-host.test.mjs.
 */

/** Second-level public suffixes merchants in Iraq and nearby are likely to use (apex = one label below these). */
const SUFFIX2 = new Set([
  "com.iq", "net.iq", "org.iq", "edu.iq", "gov.iq",
  "co.uk", "org.uk",
  "com.tr", "net.tr", "org.tr",
  "com.sa", "net.sa", "com.jo", "com.kw", "com.lb", "com.eg", "com.qa", "com.om", "com.bh", "co.ae",
  "com.sy", "com.ly", "com.ye", "com.ps", "co.il", "com.au", "co.nz", "co.za", "com.br", "co.in",
]);

/** Store slugs (same shape signup allows). */
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
/** Subdomains of ROOT_DOMAIN that are not stores. */
export const RESERVED_SUBS = new Set(["www", "app", "admin", "api"]);
/** Hosts that belong to the hosting platform itself (deploy previews, branch deploys): never a merchant domain. */
const PLATFORM_SUFFIXES = [".netlify.app", ".netlify.live", ".netlify.com", ".vercel.app", ".localhost"];

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/** Lowercase, no port, no trailing dot. */
export function cleanHost(raw: string): string {
  let h = raw.trim().toLowerCase();
  if (h.startsWith("[")) return h; // IPv6 literal: left as is (never a store)
  h = h.split(":")[0];
  return h.replace(/\.+$/, "");
}

function isIp(h: string) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":") || h.startsWith("[");
}

/** The registrable domain (mystore.com, mystore.com.iq) for a host, or null when it can't tell. */
export function apexOf(host: string): string | null {
  const labels = host.split(".");
  if (labels.length < 2) return null;
  const last2 = labels.slice(-2).join(".");
  if (SUFFIX2.has(last2)) return labels.length >= 3 ? labels.slice(-3).join(".") : null;
  return last2;
}

export function isApex(host: string): boolean {
  return apexOf(host) === host;
}

/** www.x.com ⇄ x.com. Other subdomains (shop.x.com) have no pair. */
export function pairHost(host: string): string | null {
  if (host.startsWith("www.") && isApex(host.slice(4))) return host.slice(4);
  if (isApex(host)) return `www.${host}`;
  return null;
}

/**
 * The DNS "name" field the merchant types at the registrar: "@" for the apex, "www" for www.x.com,
 * "shop" for shop.x.com (relative to the registrable domain).
 */
export function dnsName(host: string): string {
  const apex = apexOf(host);
  if (!apex || apex === host) return "@";
  return host.slice(0, -(apex.length + 1));
}

export type DomainInputError = "empty" | "invalid" | "reserved";

/**
 * Turn what a merchant typed ("https://WWW.MyStore.com/shop", "mystore.com.") into a host name, keeping their choice of
 * www or apex. Arabic-script (IDN) names come back in punycode, which is what DNS and Netlify use.
 * `reserved` lists hosts that are ours (the app host, ROOT_DOMAIN): those and anything under them are refused.
 */
export function normalizeDomain(raw: string, reserved: string[] = []): { host: string } | { error: DomainInputError } {
  let s = (raw ?? "").trim().toLowerCase();
  if (!s) return { error: "empty" };
  if (s.length > 300 || /\s/.test(s)) return { error: "invalid" };
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(s)) s = `http://${s}`;
  let host: string;
  try {
    const u = new URL(s);
    if (u.username || u.password || u.port) return { error: "invalid" };
    host = cleanHost(u.hostname);
  } catch {
    return { error: "invalid" };
  }
  if (!host || host.length > 253 || isIp(host)) return { error: "invalid" };
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return { error: "invalid" };
  if (/^\d+$/.test(labels[labels.length - 1])) return { error: "invalid" };
  if (!apexOf(host)) return { error: "invalid" };
  if (host === "localhost" || PLATFORM_SUFFIXES.some((x) => host.endsWith(x) || host === x.slice(1))) return { error: "reserved" };
  for (const r of reserved.map(cleanHost).filter(Boolean)) {
    if (host === r || host.endsWith(`.${r}`) || pairHost(host) === r) return { error: "reserved" };
  }
  return { host };
}

export type HostKind = { kind: "app" } | { kind: "sub"; slug: string } | { kind: "custom"; host: string };

/**
 * What a request's Host header is: the app itself (APP_URL host, previews, localhost, IPs), a ROOT_DOMAIN store
 * subdomain, or a merchant's own domain. With no app host configured, custom domains are off (everything is "app").
 */
export function classifyHost(rawHost: string, cfg: { appHosts: string[]; root?: string }): HostKind {
  const host = cleanHost(rawHost);
  if (!host || host === "localhost" || isIp(host) || !host.includes(".")) return { kind: "app" };
  if (PLATFORM_SUFFIXES.some((x) => host.endsWith(x))) return { kind: "app" };
  const apps = cfg.appHosts.map(cleanHost).filter(Boolean);
  if (apps.some((a) => host === a || host === `www.${a}`)) return { kind: "app" };
  const root = cfg.root ? cleanHost(cfg.root) : "";
  if (root) {
    if (host === root || host === `www.${root}`) return { kind: "app" };
    if (host.endsWith(`.${root}`)) {
      const sub = host.slice(0, -(root.length + 1));
      return SLUG.test(sub) && !RESERVED_SUBS.has(sub) ? { kind: "sub", slug: sub } : { kind: "app" };
    }
  }
  if (!apps.length) return { kind: "app" };
  return { kind: "custom", host };
}

/** Paths served as they are on a store host (shared assets, APIs, the store's own /s/<slug> links). */
const PASS = /^\/(img|og|api|c|icons|_next)\//;
const PASS_EXACT = new Set(["/robots.txt", "/sitemap.xml", "/favicon.ico", "/sw.js"]);

/**
 * Where a request on a store host (subdomain or custom domain) goes: null = serve the path unchanged,
 * otherwise the /s/<slug>/... path to rewrite to. Store pages link to /s/<slug>/..., so those pass through
 * (and stay on the store's host); another store's /s/<other> path becomes /s/<slug>/s/<other>, a 404.
 */
export function storeRewritePath(path: string, slug: string): string | null {
  if (PASS.test(path) || PASS_EXACT.has(path)) return null;
  if (path === `/s/${slug}` || path.startsWith(`/s/${slug}/`)) return null;
  return `/s/${slug}${path === "/" ? "" : path}`;
}
