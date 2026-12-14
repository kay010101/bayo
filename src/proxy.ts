import { NextResponse, type NextRequest } from "next/server";

// When ROOT_DOMAIN is set (e.g. bayo.iq), store-name.bayo.iq is served from /s/store-name.
// In the trial phase ROOT_DOMAIN is empty and stores live at /s/store-name.
const ROOT = process.env.ROOT_DOMAIN;
const RESERVED = new Set(["www", "app", "admin", "api"]);

export function proxy(req: NextRequest) {
  if (!ROOT) return NextResponse.next();
  const host = (req.headers.get("host") ?? "").split(":")[0];
  if (!host.endsWith(`.${ROOT}`)) return NextResponse.next();
  const sub = host.slice(0, -(ROOT.length + 1));
  if (!sub || sub.includes(".") || RESERVED.has(sub)) return NextResponse.next();
  const url = req.nextUrl.clone();
  if (url.pathname.startsWith("/img/") || url.pathname.startsWith("/api/")) return NextResponse.next();
  url.pathname = `/s/${sub}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|landing/).*)"],
};
