import { NextResponse, type NextRequest } from "next/server";
import { classifyHost, cleanHost, storeRewritePath } from "@/lib/store-url/host";

// Store hosts, besides the app itself:
// - ROOT_DOMAIN (e.g. bayo.iq): store-name.bayo.iq is served from /s/store-name. Unset in the trial phase.
// - A Pro merchant's own domain (stores.custom_domain, status active): served from /s/<slug> the same way.
// On a store host, the store's own links (/s/<slug>/...) pass through unchanged, so customers stay on that host.
const ROOT = process.env.ROOT_DOMAIN?.toLowerCase();
const APP_URL = (process.env.APP_URL ?? "").replace(/\/+$/, "");
const APP_HOST = (() => {
  try {
    return APP_URL ? new URL(APP_URL).hostname : "";
  } catch {
    return "";
  }
})();
/** Pages that must never be framed by another site (clickjacking). */
const PRIVATE = /^\/(dashboard|admin|login|signup)(\/|$)/;

function secure(res: NextResponse, pathname: string) {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  if (PRIVATE.test(pathname)) {
    res.headers.set("X-Frame-Options", "DENY");
    res.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
  }
  if (process.env.NODE_ENV === "production") res.headers.set("Strict-Transport-Security", "max-age=31536000");
  return res;
}

function serveStore(req: NextRequest, slug: string) {
  const path = req.nextUrl.pathname;
  const target = storeRewritePath(path, slug);
  if (!target) return secure(NextResponse.next(), path);
  const url = req.nextUrl.clone();
  url.pathname = target;
  return secure(NextResponse.rewrite(url), target);
}

// --- Custom domains ------------------------------------------------------------------------------------------------
// On Netlify the proxy runs as an edge function (Deno), where the `postgres` client can't be trusted to work, so the
// lookup is a small fetch to /api/internal/domain on the app host, kept in memory per instance for a short time.
type Lookup = { slug: string; host: string; serve: boolean } | null;
const FOUND_TTL = 60_000;
const MISSING_TTL = 30_000;
const ERROR_TTL = 5_000;
const MAX_ENTRIES = 1000;
const cache = new Map<string, { value: Lookup; error: boolean; until: number }>();

async function lookupDomain(host: string): Promise<{ value: Lookup; error: boolean }> {
  const now = Date.now();
  const hit = cache.get(host);
  if (hit && hit.until > now) return hit;
  let value: Lookup = null;
  let error = false;
  try {
    const res = await fetch(`${APP_URL}/api/internal/domain?host=${encodeURIComponent(host)}`, {
      headers: { accept: "application/json", "x-bayo-proxy": "1" },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const body = (await res.json()) as { slug?: unknown; host?: unknown; serve?: unknown };
      if (typeof body.slug === "string" && typeof body.host === "string")
        value = { slug: body.slug, host: body.host, serve: body.serve === true };
    } else if (res.status !== 404) error = true;
  } catch {
    error = true;
  }
  if (cache.size >= MAX_ENTRIES) {
    for (const [k, v] of cache) if (v.until <= now) cache.delete(k);
    if (cache.size >= MAX_ENTRIES) cache.clear();
  }
  const entry = { value, error, until: now + (error ? ERROR_TTL : value ? FOUND_TTL : MISSING_TTL) };
  cache.set(host, entry);
  return entry;
}

async function serveCustomDomain(req: NextRequest, host: string) {
  const path = req.nextUrl.pathname;
  const { value, error } = await lookupDomain(host);
  if (error) {
    return secure(new NextResponse("Store is temporarily unavailable, please try again.", {
      status: 503,
      headers: { "Retry-After": "5", "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    }), path);
  }
  // Unknown or not-yet-active domain: send visitors to Bayo itself.
  if (!value) return NextResponse.redirect(`${APP_URL}/`, 307);
  // Downgraded, suspended or expired: the domain stops serving; the store's Bayo page shows its normal state.
  if (!value.serve) return NextResponse.redirect(`${APP_URL}/s/${value.slug}`, 307);
  // www ⇄ apex: one canonical host.
  if (cleanHost(value.host) !== host) {
    const url = new URL(`https://${value.host}${path}${req.nextUrl.search}`);
    return NextResponse.redirect(url, 308);
  }
  return serveStore(req, value.slug);
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const where = classifyHost(req.headers.get("host") ?? "", { appHosts: APP_HOST ? [APP_HOST] : [], root: ROOT });
  if (where.kind === "sub") return serveStore(req, where.slug);
  // The lookup route and Next's internals are always served as they are (also on custom hosts: settings probes them).
  if (where.kind === "custom" && !path.startsWith("/api/internal/")) return serveCustomDomain(req, where.host);
  return secure(NextResponse.next(), path);
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|landing/).*)"],
};
