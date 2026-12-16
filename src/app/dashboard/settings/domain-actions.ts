"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { planFeatures } from "@/lib/plan";
import { addDomainAliases, netlifyConfigured, removeDomainAliases, requestCertificate } from "@/lib/netlify-domains";
import type { DomainColumns } from "@/lib/store-url";
import { domainToUnicode } from "node:url";
import { normalizeDomain, pairHost } from "@/lib/store-url/host";

/** Arabic (IDN) domains in messages as people write them, not as "xn--…". */
const shown = (host: string) => domainToUnicode(host) || host;
import { checkDns, probeHttps, SITE_DOMAIN } from "./domain-dns";

/**
 * Merchant's own domain (Pro): save → add DNS records at the registrar → "check" (DNS resolved here, then the Netlify
 * alias is added and the store goes live) → remove. Every action is owner-only and re-checks the plan gate.
 *
 * domain_error codes (shown by DomainSection; the admin's attention list picks up status 'verifying'):
 *   dns_none | dns_wrong|<found> | dns_aaaa|<found> | dns_lookup   — status pending_dns (merchant fixes DNS)
 *   needs_admin       — DNS right, no Netlify API env: an admin adds the alias by hand (status verifying)
 *   netlify_failed | netlify_limit — DNS right, Netlify API failed or the site is at its alias limit (status verifying)
 *   netlify_rejected  — Netlify refused the name (used on another Netlify account/site): status error
 *   pair_missing      — status active, but the www/apex pair has no DNS yet (only the chosen host is connected)
 */

export type DomainState = { ok?: string; error?: string } | undefined;

/** Seconds between two checks of the same store (DNS lookups + Netlify API calls). */
const CHECK_GAP_S = 15;

type Row = DomainColumns & { id: string };

function reservedHosts(): string[] {
  const out = [SITE_DOMAIN];
  try {
    if (process.env.APP_URL) out.push(new URL(process.env.APP_URL).hostname);
  } catch {}
  if (process.env.ROOT_DOMAIN) out.push(process.env.ROOT_DOMAIN);
  return out;
}

const hostsOf = (host: string) => [host, pairHost(host)].filter((h): h is string => !!h);

export async function saveDomain(input: string): Promise<DomainState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const t = m.merchant.domain;
  if (!planFeatures(store).customDomain) return { error: t.errors.pro };
  const parsed = normalizeDomain(String(input ?? ""), reservedHosts());
  if ("error" in parsed) return { error: t.errors[parsed.error] };
  const host = parsed.host;
  const current = (store as typeof store & DomainColumns).custom_domain ?? null;
  if (current === host) return { ok: t.results.saved };

  const taken = await sql`
    select 1 from stores where id <> ${store.id} and custom_domain = any(${hostsOf(host)}::text[]) limit 1`;
  if (taken.length) return { error: t.errors.taken };

  // Switching domains: the old one stops first (its Netlify aliases go too).
  if (current && netlifyConfigured()) await removeDomainAliases(hostsOf(current));
  try {
    await sql`
      update stores set custom_domain = ${host}, domain_status = 'pending_dns', domain_error = null, domain_checked_at = null
      where id = ${store.id}`;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: t.errors.taken };
    return { error: t.errors.failed };
  }
  revalidatePath("/dashboard/settings");
  return { ok: t.results.saved };
}

export async function checkDomain(): Promise<DomainState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const t = m.merchant.domain;
  if (!planFeatures(store).customDomain) return { error: t.errors.pro };

  // One check per store every CHECK_GAP_S seconds, across all server instances (atomic claim on domain_checked_at).
  const [row] = await sql<Row[]>`
    update stores set domain_checked_at = now()
    where id = ${store.id} and custom_domain is not null
      and (domain_checked_at is null or domain_checked_at < now() - make_interval(secs => ${CHECK_GAP_S}))
    returning id, custom_domain, domain_status`;
  if (!row?.custom_domain) {
    const [exists] = await sql`select 1 from stores where id = ${store.id} and custom_domain is not null`;
    return { error: exists ? t.errors.tooSoon : t.errors.empty };
  }
  const host = row.custom_domain;
  const pair = pairHost(host);

  const set = async (status: "pending_dns" | "verifying" | "active" | "error", error: string | null) => {
    await sql`update stores set domain_status = ${status}, domain_error = ${error} where id = ${store.id} and custom_domain = ${host}`;
    revalidatePath("/dashboard/settings");
  };

  let dns, pairDns;
  try {
    [dns, pairDns] = await Promise.all([checkDns(host), pair ? checkDns(pair) : Promise.resolve(null)]);
  } catch {
    return { error: t.errors.lookup };
  }
  if (!dns.ok) {
    const found = dns.found.slice(0, 4).join(", ");
    // A lookup failure says nothing about the records: keep the current status (an active domain stays active).
    if (dns.problem === "lookup") return { error: t.errors.lookup };
    await set("pending_dns", `dns_${dns.problem}${found ? `|${found}` : ""}`);
    return { error: f(t.errors[dns.problem], { host: shown(host), found }) };
  }
  const pairOk = !!(pair && pairDns?.ok);
  const live = pairOk ? f(t.results.activePair, { host: shown(host), pair: shown(pair!) }) : t.results.active;

  if (netlifyConfigured()) {
    const res = await addDomainAliases(pairOk ? [host, pair!] : [host]);
    if (!res.ok) {
      // Rejected = the name is claimed on another Netlify account (merchant must free it): status error.
      await set(res.code === "rejected" ? "error" : "verifying", `netlify_${res.code}`);
      return { error: res.code === "rejected" ? t.errors.rejected : t.errors.netlify };
    }
    await set("active", pair && !pairOk ? "pair_missing" : null);
    await requestCertificate();
    return { ok: live };
  }
  // No API access: active once the domain answers over https (an admin added the alias and the certificate is out).
  if (await probeHttps(host)) {
    await set("active", pair && !pairOk ? "pair_missing" : null);
    return { ok: live };
  }
  await set("verifying", "needs_admin");
  return { ok: t.results.waitingAdmin };
}

/** Owner-only but not plan-gated: a downgraded store can still take its domain off. */
export async function removeDomain(): Promise<DomainState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const t = m.merchant.domain;
  const [row] = await sql<Row[]>`select id, custom_domain from stores where id = ${store.id}`;
  if (row?.custom_domain && netlifyConfigured()) {
    const res = await removeDomainAliases(hostsOf(row.custom_domain));
    // The proxy stops serving it either way (no active row); a leftover alias only uses one of Netlify's slots.
    if (!res.ok) console.error(`[domain] alias removal failed for store ${store.id}: ${res.code}`);
  }
  try {
    await sql`
      update stores set custom_domain = null, domain_status = null, domain_error = null, domain_checked_at = null
      where id = ${store.id}`;
  } catch {
    return { error: t.errors.failed };
  }
  revalidatePath("/dashboard/settings");
  return { ok: t.results.removed };
}
