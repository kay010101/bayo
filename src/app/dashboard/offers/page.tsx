import type { Metadata } from "next";
import { SubmitButton } from "@/components/FormBits";
import { requireOwner } from "@/lib/auth";
import type { Messages } from "@/i18n/messages";
import { sql } from "@/lib/db";
import { getI18n } from "@/i18n/server";
import { count, dateFmt, f, money } from "@/i18n/format";
import { describeOffer, offerProductIds, parseOfferParams, type OfferKind } from "@/lib/order-hooks/offers";
import { planFeatures } from "@/lib/plan";
import { setOfferActive, setUpsell } from "./actions";
import { DeleteOfferButton, EditOffer, OfferForm, type ExistingOffer, type OfferInitial, type PickProduct } from "./OfferForm";
import { ProLock } from "../_ui/ProLock";
import { Badge, CARD, EmptyState, H2, Icon, PageHeader } from "../_ui/kit";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.offers.title };
}

type Row = {
  id: string;
  kind: OfferKind;
  active: boolean;
  starts_at: Date | null;
  ends_at: Date | null;
  params: Record<string, unknown>;
  starts_day: string;
  ends_day: string;
  state: "active" | "paused" | "scheduled" | "ended";
};

/** Round a suggested free-delivery minimum up to a tidy 5,000. */
const tidy = (n: number) => Math.max(5000, Math.ceil(n / 5000) * 5000);

export default async function OffersPage() {
  // Owner only (staff are sent to products with the "owner only" notice): offers are money off every order.
  const { store } = await requireOwner();
  const { m, locale } = await getI18n();
  const t = m.dashboard.offers;

  // Basic: a teaser with the store's own numbers (average order, a free-delivery minimum that would fit it).
  if (!planFeatures(store).autoOffers) {
    const [{ avg, n }] = await sql<{ avg: number; n: number }[]>`
      select coalesce(round(avg(subtotal)), 0)::int as avg, count(*)::int as n from orders
      where store_id = ${store.id} and status <> 'cancelled' and created_at > now() - interval '30 days'`;
    const stats = n >= 3 && avg > 0 ? f(t.lockStats, { avg: money(avg, locale), suggest: money(tidy(avg * 1.25), locale) }) : t.lockStatsNone;
    return (
      <div className="grid gap-8">
        <PageHeader title={t.title} sub={t.intro} />
        <ProLock title={t.lockTitle} body={`${t.lockBody} ${stats}`} cta={t.lockCta} />
      </div>
    );
  }

  const fmt = dateFmt(locale, { dateStyle: "medium" });
  const [offers, products, usage, [{ upsell }]] = await Promise.all([
    sql<Row[]>`
      select id, kind, active, starts_at, ends_at, params,
             coalesce(to_char(starts_at at time zone 'Asia/Baghdad', 'YYYY-MM-DD'), '') as starts_day,
             coalesce(to_char(ends_at at time zone 'Asia/Baghdad', 'YYYY-MM-DD'), '') as ends_day,
             case when not active then 'paused'
                  when ends_at is not null and ends_at <= now() then 'ended'
                  when starts_at is not null and starts_at > now() then 'scheduled'
                  else 'active' end as state
      from offers where store_id = ${store.id}
      order by active desc, created_at desc
      limit 50`,
    sql<PickProduct[]>`
      select id, name, price, images[1] as image, category from products
      where store_id = ${store.id} and not is_draft
      order by sort, created_at desc
      limit 500`,
    // How many (not cancelled) orders got each offer, and (free delivery) the delivery fees it waived.
    sql<{ id: string; n: number; waived: number }[]>`
      select x->>'id' as id, count(*)::int as n,
             coalesce(sum((x->>'amount')::bigint) filter (where x->>'kind' = 'free_delivery_over' and (x->>'amount') ~ '^[0-9]{1,10}$'), 0)::float8 as waived
      from orders o, jsonb_array_elements(case when jsonb_typeof(o.offers) = 'array' then o.offers else '[]'::jsonb end) x
      where o.store_id = ${store.id} and o.status <> 'cancelled'
      group by 1`,
    sql<{ upsell: boolean }[]>`select upsell_enabled as upsell from stores where id = ${store.id}`,
  ]);
  const used = new Map(usage.map((u) => [u.id, u.n]));
  const waivedBy = new Map(usage.map((u) => [u.id, u.waived]));
  // Offers still in play (running, paused or not started yet): the form warns before adding the same one again.
  const existing: ExistingOffer[] = offers
    .filter((o) => o.state !== "ended")
    .map((o) => ({ id: o.id, kind: o.kind, params: o.params, label: describeOffer(m.store.offers.labels, o, locale) || t.kinds[o.kind] }));
  const nameOf = new Map(products.map((p) => [p.id.toLowerCase(), p.name]));

  return (
    <div className="grid gap-8">
      <PageHeader title={t.title} sub={t.intro} />

      <OfferForm products={products} existing={existing} />

      <section aria-labelledby="offer-list">
        <h2 id="offer-list" className={H2}>
          {t.listTitle}
        </h2>
        {offers.length === 0 ? (
          <EmptyState icon="sparkle" className="mt-3">
            {t.empty}
          </EmptyState>
        ) : (
          <ul className="mt-3 grid gap-4">
            {offers.map((o) => {
              const label = describeOffer(m.store.offers.labels, o, locale) || t.kinds[o.kind];
              const names = offerProductIds(o.kind, o.params).map((id) => nameOf.get(id)).filter(Boolean) as string[];
              const n = used.get(o.id) ?? 0;
              const valid = !!parseOfferParams(o.kind, o.params);
              const initial: OfferInitial = { id: o.id, kind: o.kind, params: o.params, starts: o.starts_day, ends: o.ends_day };
              const tone = o.state === "active" ? "good" : o.state === "scheduled" ? "info" : o.state === "ended" ? "bad" : "neutral";
              return (
                <li key={o.id} className="panel p-5 md:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-muted">{t.kinds[o.kind]}</p>
                      <p className="mt-0.5 text-lg font-semibold leading-snug text-pretty">{label}</p>
                    </div>
                    <Badge tone={tone} dot={o.state === "active"}>
                      {t.status[o.state]}
                    </Badge>
                  </div>
                  {names.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t.products}>
                      {names.map((nm, i) => (
                        <li key={i} className="chip text-xs">
                          {nm}
                        </li>
                      ))}
                    </ul>
                  )}
                  <ul className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm tabular-nums rounded-[20px] bg-paper/70 p-4 sm:rounded-none sm:bg-transparent sm:p-0 text-muted">
                    <li>
                      {[o.starts_at ? f(t.from, { date: fmt.format(new Date(o.starts_at)) }) : "", o.ends_at ? f(t.until, { date: fmt.format(new Date(o.ends_at)) }) : t.noEnd]
                        .filter(Boolean)
                        .join(m.merchant.listSep)}
                    </li>
                    <li>{n > 0 ? count(n, t.usedCount, locale) : t.notUsed}</li>
                    {o.kind === "free_delivery_over" && (waivedBy.get(o.id) ?? 0) > 0 && (
                      <li className="sm:col-span-2">{f(t.waivedSoFar, { amount: money(waivedBy.get(o.id) ?? 0, locale) })}</li>
                    )}
                  </ul>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    {valid && <EditOffer products={products} initial={initial} label={label} existing={existing} />}
                    <form action={setOfferActive} className="sm:ms-auto">
                      <input type="hidden" name="id" value={o.id} />
                      <input type="hidden" name="active" value={o.active ? "0" : "1"} />
                      <SubmitButton className="btn btn-sm btn-quiet max-sm:min-h-11" pending={m.common.loading}>
                        {o.active ? t.pause : t.activate}
                      </SubmitButton>
                    </form>
                    <DeleteOfferButton id={o.id} label={label} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-sm text-muted leading-relaxed flex items-start gap-2 max-w-3xl">
          <Icon name="sparkle" className="w-4 h-4 mt-[0.2em]" />
          <span>{t.rules}</span>
        </p>
      </section>

      <UpsellToggle on={upsell} t={t} pending={m.common.loading} />
    </div>
  );
}

/** "اقتراح المنتجات بالسلة" on/off: one clear state badge and one button. */
function UpsellToggle({ on, t, pending }: { on: boolean; t: Messages["dashboard"]["offers"]; pending: string }) {
  return (
    <section className={`${CARD} flex flex-wrap items-center justify-between gap-4`} aria-labelledby="upsell-h">
      <div className="min-w-0 max-w-xl">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="upsell-h" className={H2}>
            {t.upsellTitle}
          </h2>
          <Badge tone={on ? "good" : "neutral"} dot={on}>
            {on ? t.upsellOn : t.upsellOff}
          </Badge>
        </div>
        <p className="mt-1 text-muted leading-relaxed">{t.upsellBody}</p>
      </div>
      <form action={setUpsell} className="max-sm:w-full">
        <input type="hidden" name="on" value={on ? "0" : "1"} />
        <SubmitButton className={`btn ${on ? "btn-quiet" : "btn-primary"} max-sm:w-full`} pending={pending}>
          {on ? t.upsellTurnOff : t.upsellTurnOn}
        </SubmitButton>
      </form>
    </section>
  );
}
