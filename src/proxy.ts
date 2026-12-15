import { NextResponse, type NextRequest } from "next/server";

// When ROOT_DOMAIN is set (e.g. bayo.iq), store-name.bayo.iq is served from /s/store-name.
// In the trial phase ROOT_DOMAIN is empty and stores live at /s/store-name.
const ROOT = process.env.ROOT_DOMAIN?.toLowerCase();
const RESERVED = new Set(["www", "app", "admin", "api"]);
/** Same shape signup allows for slugs. */
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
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

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (!ROOT) return secure(NextResponse.next(), path);
  const host = (req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  if (!host.endsWith(`.${ROOT}`)) return secure(NextResponse.next(), path);
  const sub = host.slice(0, -(ROOT.length + 1));
  if (!SLUG.test(sub) || RESERVED.has(sub)) return secure(NextResponse.next(), path);
  if (path.startsWith("/img/") || path.startsWith("/c/") || path.startsWith("/og/") || path.startsWith("/api/") || path === "/robots.txt" || path === "/sitemap.xml") return secure(NextResponse.next(), path);
  const url = req.nextUrl.clone();
  url.pathname = `/s/${sub}${path === "/" ? "" : path}`;
  return secure(NextResponse.rewrite(url), url.pathname);
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|landing/).*)"],
};
