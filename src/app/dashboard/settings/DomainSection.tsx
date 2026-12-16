import { domainToUnicode } from "node:url";
import type { Store } from "@/lib/db";
import { f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { planFeatures } from "@/lib/plan";
import { storeBaseUrl, activeCustomDomain, type DomainColumns } from "@/lib/store-url";
import { dnsName, isApex, pairHost } from "@/lib/store-url/host";
import { ProLock } from "../_ui/ProLock";
import { APEX_IP, APEX_LB, SITE_DOMAIN } from "./domain-dns";
import { DomainForm, type DnsRecord, type DomainProps } from "./DomainForm";

/** An Arabic (IDN) domain as people write it: "xn--mgbh0fb.com" → "مثال.com" (ASCII ones are unchanged). */
const shown = (host: string) => domainToUnicode(host) || host;

/** Records the merchant adds at their registrar for `host` (and its www/apex pair). Values: Netlify external-DNS docs. */
function recordsFor(host: string): DnsRecord[] {
  const pair = pairHost(host);
  const cname = (h: string, required: boolean): DnsRecord => ({
    type: "CNAME",
    name: dnsName(h),
    value: SITE_DOMAIN,
    host: h,
    hostShown: shown(h),
    required,
    apex: false,
  });
  const a = (h: string, required: boolean): DnsRecord => ({ type: "A", name: "@", value: APEX_IP, host: h, hostShown: shown(h), required, apex: true });
  if (isApex(host)) return [a(host, true), ...(pair ? [cname(pair, false)] : [])];
  if (pair) return [cname(host, true), a(pair, false)];
  return [cname(host, true)];
}

/** Settings card "your own domain" (Pro). Basic stores see a teaser with their current link instead. */
export default async function DomainSection({ store }: { store: Store }) {
  const { m } = await getI18n();
  const t = m.merchant.domain;
  const s = store as Store & DomainColumns;
  const wrap = "scroll-mt-32 lg:scroll-mt-24";

  if (!planFeatures(store).customDomain) {
    const link = storeBaseUrl(store).replace(/^https?:\/\//, "");
    return (
      <section id="set-domain" aria-label={t.title} className={wrap}>
        <ProLock title={t.lockTitle} body={f(t.lockBody, { link })} cta={t.lockCta} />
      </section>
    );
  }

  const host = s.custom_domain ?? null;
  const props: DomainProps = {
    host,
    hostShown: host ? shown(host) : null,
    status: host ? (s.domain_status ?? "pending_dns") : null,
    error: s.domain_error ?? null,
    checkedAt: s.domain_checked_at ? new Date(s.domain_checked_at).toISOString() : null,
    records: host ? recordsFor(host) : [],
    pair: host ? pairHost(host) : null,
    pairShown: host && pairHost(host) ? shown(pairHost(host)!) : null,
    apexTarget: APEX_LB,
    // Live only when the proxy really serves it (connected, plan and store open).
    live: host ? activeCustomDomain(s) === host : false,
  };
  return <DomainForm {...props} />;
}
