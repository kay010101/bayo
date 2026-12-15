import { Resolver } from "node:dns/promises";

/**
 * DNS records a merchant adds at their registrar to point their domain to Bayo on Netlify, and the server-side check.
 * Values from Netlify's "Configure external DNS for a custom domain" docs:
 * - subdomain (www.mystore.com): CNAME → the site's Netlify subdomain (bayo-iq.netlify.app)
 * - apex (mystore.com): ALIAS / ANAME / flattened CNAME → apex-loadbalancer.netlify.com, or as a fallback an A record →
 *   75.2.60.5 (Netlify's load balancer)
 */
export const SITE_DOMAIN = (process.env.NETLIFY_SITE_DOMAIN?.trim() || "bayo-iq.netlify.app").toLowerCase();
export const APEX_LB = "apex-loadbalancer.netlify.com";
export const APEX_IP = "75.2.60.5";

export type DnsCheck =
  | { ok: true; via: "cname" | "a" }
  /** none: no record yet; wrong: points elsewhere (found lists what it points to); aaaa: an IPv6 record points
   *  elsewhere (blocks the certificate); lookup: DNS servers didn't answer. */
  | { ok: false; problem: "none" | "wrong" | "aaaa" | "lookup"; found: string[] };

type Answer = string[] | "fail";

const norm = (s: string) => s.toLowerCase().replace(/\.+$/, "");
/** NXDOMAIN / no records of this type: an empty answer, not a failure. */
const EMPTY_CODES = new Set(["ENOTFOUND", "ENODATA"]);

function resolvers(): Resolver[] {
  // Public resolvers first (fresh answers, not the host's cache), then the system's own.
  const pub = new Resolver({ timeout: 3000, tries: 2 });
  pub.setServers(["1.1.1.1", "8.8.8.8"]);
  return [pub, new Resolver({ timeout: 3000, tries: 2 })];
}

type R = Pick<Resolver, "resolveCname" | "resolve4" | "resolve6">;

async function ask(rs: R[], kind: "CNAME" | "A" | "AAAA", host: string): Promise<Answer> {
  for (const r of rs) {
    try {
      const out = kind === "CNAME" ? await r.resolveCname(host) : kind === "A" ? await r.resolve4(host) : await r.resolve6(host);
      return out.map(norm);
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (EMPTY_CODES.has(code)) return [];
      // timeout / servfail / refused: try the next resolver
    }
  }
  return "fail";
}

const list = (a: Answer) => (a === "fail" ? [] : a);

/** Does `host` point to Bayo's Netlify site? */
export async function checkDns(host: string, rs: R[] = resolvers()): Promise<DnsCheck> {
  const [cname, a, aaaa] = await Promise.all([ask(rs, "CNAME", host), ask(rs, "A", host), ask(rs, "AAAA", host)]);
  if (cname === "fail" && a === "fail") return { ok: false, problem: "lookup", found: [] };

  const cn = list(cname);
  if (cn.includes(SITE_DOMAIN) || cn.includes(APEX_LB)) return { ok: true, via: "cname" };
  if (cn.length) return { ok: false, problem: "wrong", found: cn };

  const v4 = list(a);
  if (!v4.length) return { ok: false, problem: "none", found: [] };
  const [lb4, site4, lb6, site6] = await Promise.all([
    ask(rs, "A", APEX_LB),
    ask(rs, "A", SITE_DOMAIN),
    ask(rs, "AAAA", APEX_LB),
    ask(rs, "AAAA", SITE_DOMAIN),
  ]);
  const ok4 = new Set([APEX_IP, ...list(lb4), ...list(site4)]);
  if (!v4.every((ip) => ok4.has(ip))) return { ok: false, problem: "wrong", found: v4 };
  const ok6 = new Set([...list(lb6), ...list(site6)]);
  const bad6 = list(aaaa).filter((ip) => !ok6.has(ip));
  if (bad6.length) return { ok: false, problem: "aaaa", found: bad6 };
  return { ok: true, via: "a" };
}

/** Over https: does the domain reach this site with a valid certificate? (Netlify alias added + TLS issued.) */
export async function probeHttps(host: string): Promise<boolean> {
  try {
    const res = await fetch(`https://${host}/api/internal/domain?probe=1`, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { bayo?: unknown };
    return body.bayo === "domain-probe";
  } catch {
    return false;
  }
}
