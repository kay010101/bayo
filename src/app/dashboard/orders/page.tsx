import Link from "next/link";
import type { Metadata } from "next";
import { CopyButton } from "@/components/CopyButton";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { getI18n } from "@/i18n/server";
import { dateFmt, f, money, num } from "@/i18n/format";
import { assignCourier, blockOrderPhone, markFake, setStatus, unflagOrder } from "./actions";
import { TransferReceipt, transferStatus } from "./TransferReceipt";
import { filterQuery, parseFilter, RANGES, STATUSES } from "./filters";
import { findOrders } from "./query";
import { SelectBox, SelectionBar, SelectionProvider, SelectionTools } from "./Selection";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.merchant.orders.title };
}

type SP = { s?: string | string[]; q?: string | string[]; range?: string | string[] };

const pill = (on: boolean) =>
  `shrink-0 rounded-full px-4 h-11 md:h-10 grid place-items-center text-sm font-medium whitespace-nowrap ${
    on ? "bg-ink text-paper dark:bg-bayo-solid dark:text-white" : "bg-surface ring-1 ring-line hover:bg-chip"
  }`;
/** Phones: one scrolling row that runs to the screen edges (no scrollbar); from md the pills wrap. */
const pillRow =
  "flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1 -mx-5 px-5 scroll-px-5 md:mx-0 md:px-0 md:flex-wrap md:overflow-visible";

export default async function Orders({ searchParams }: { searchParams: Promise<SP> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.merchant.orders;
  const tt = m.merchant.orderTools;
  const filter = parseFilter(await searchParams);
  const { status, q, range } = filter;
  const filtered = !!(status || q || range !== "all");
  const fmt = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const sep = m.merchant.listSep;
  // "كود {code}": the code itself is isolated LTR, the words around it follow the language.
  const [couponPre, couponPost = ""] = tt.coupon.split("{code}");

  const orders = await findOrders(store.id, filter, 200);
  const phones = [...new Set(orders.map((o) => o.phone))];
  const [blockedRows, [{ blockedCount }]] = await Promise.all([
    phones.length
      ? sql<{ phone: string }[]>`select phone from blocked_phones where store_id = ${store.id} and phone = any(${phones}::text[])`
      : Promise.resolve([] as { phone: string }[]),
    sql<{ blockedCount: number }[]>`select count(*)::int as "blockedCount" from blocked_phones where store_id = ${store.id}`,
  ]);
  const blocked = new Set(blockedRows.map((r) => r.phone));
  const tc = m.merchant.couriers;
  const couriers = await sql<{ id: string; name: string; active: boolean }[]>`
    select id, name, active from couriers where store_id = ${store.id} order by active desc, created_at, id`;
  const activeCouriers = couriers.filter((c) => c.active);
  const courierName = new Map(couriers.map((c) => [c.id, c.name]));

  const statusFilters = [{ key: "" as const, label: t.all }, ...STATUSES.map((k) => ({ key: k, label: m.common.orderStatus[k] }))];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <div className="flex flex-wrap gap-2">
          {/* A plain link: the route answers with a file download. */}
          <a href={`/dashboard/orders/export${filterQuery(filter)}`} className="btn btn-sm btn-quiet max-sm:min-h-11">
            <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />
            </svg>
            {tt.exportCsv}
          </a>
          <Link href="/dashboard/orders/blocked" className="btn btn-sm btn-quiet max-sm:min-h-11">
            {tt.blockedLink}
            {blockedCount > 0 && <span className="text-muted">({num(blockedCount, locale)})</span>}
          </Link>
          <Link href="/dashboard/couriers" className="btn btn-sm btn-quiet max-sm:min-h-11">
            {tc.link}
          </Link>
        </div>
      </div>

      {/* Search: a plain GET form, so the results page can be shared, reloaded and printed. */}
      <form role="search" action="/dashboard/orders" className="mt-5 flex gap-2">
        {status && <input type="hidden" name="s" value={status} />}
        {range !== "all" && <input type="hidden" name="range" value={range} />}
        <label htmlFor="orders-q" className="sr-only">{tt.searchLabel}</label>
        <input
          id="orders-q"
          type="search"
          name="q"
          defaultValue={q}
          placeholder={tt.searchPlaceholder}
          maxLength={60}
          autoComplete="off"
          dir="auto"
          className="input flex-1 min-w-0"
        />
        <button className="btn btn-primary shrink-0 px-5">{tt.search}</button>
      </form>
      {q && (
        <Link href={`/dashboard/orders${filterQuery({ status, range })}`} className="mt-2 inline-flex min-h-11 items-center text-sm text-bayo underline">
          {tt.clearSearch}
        </Link>
      )}

      <nav aria-label={tt.rangeLabel} className={`mt-4 ${pillRow}`}>
        {RANGES.map((r) => (
          <Link key={r} href={`/dashboard/orders${filterQuery({ status, q, range: r })}`} aria-current={range === r ? "page" : undefined} className={pill(range === r)}>
            {tt.ranges[r]}
          </Link>
        ))}
      </nav>
      <nav aria-label={t.filtersLabel} className={`mt-2 ${pillRow}`}>
        {statusFilters.map((x) => (
          <Link
            key={x.key}
            href={`/dashboard/orders${filterQuery({ status: x.key, q, range })}`}
            aria-current={status === x.key ? "page" : undefined}
            className={pill(status === x.key)}
          >
            {x.label}
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <div className="mt-8 panel px-6 py-10 md:p-12 text-center">
          <span aria-hidden className="mx-auto w-14 h-14 rounded-full bg-chip text-bayo grid place-items-center">
            <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
              <path d="M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM9 9h6M9 13h6" />
            </svg>
          </span>
          <p className="mt-4 text-muted max-w-md mx-auto leading-relaxed">{q ? tt.noResults : filtered ? t.emptyFiltered : t.empty}</p>
          {/* No orders at all: the next step is sharing the store link, so offer it right here. */}
          {!filtered && (
            <CopyButton
              text={`${process.env.APP_URL ?? ""}/s/${store.slug}`}
              label={m.dashboard.home.copyLink}
              done={m.dashboard.home.linkCopied}
              className="btn btn-primary mt-6 max-sm:w-full"
            />
          )}
        </div>
      ) : (
        <SelectionProvider ids={orders.map((o) => o.id)} newIds={orders.filter((o) => o.status === "new").map((o) => o.id)}>
          <div className="mt-5">
            <SelectionTools />
          </div>
          <ul className="mt-4 mb-28 grid gap-4">
            {orders.map((o) => {
              const wa = `https://wa.me/${o.phone}?text=${encodeURIComponent(
                f(t.waMessage, { name: o.customer_name, ref: o.ref, store: store.name, total: money(o.total, locale) }),
              )}`;
              const isBlocked = blocked.has(o.phone);
              return (
                <li key={o.id} id={o.ref} className={`panel p-4 sm:p-5 scroll-mt-24 ${o.flagged ? "border-bad/60 ring-1 ring-bad/30" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <SelectBox id={o.id} orderRef={o.ref} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <h2 className="text-lg font-semibold leading-snug [overflow-wrap:anywhere]">{o.customer_name}</h2>
                          <span className="text-sm text-muted" dir="ltr">#{o.ref}</span>
                          {o.flagged && (
                            <span className="self-center rounded-full bg-bad/10 text-bad px-2.5 py-0.5 text-xs font-semibold">{tt.flagged}</span>
                          )}
                          {o.cash_collected && (
                            <span className="self-center rounded-full bg-ok/10 text-ok px-2.5 py-0.5 text-xs font-semibold">{tc.cashCollected}</span>
                          )}
                        </div>
                        <p className="text-sm text-muted">{fmt.format(new Date(o.created_at))}</p>
                      </div>
                    </div>
                    <span className="tag text-base shrink-0 mt-0.5">{money(o.total, locale)}</span>
                  </div>

                  <ul className="mt-4 grid gap-2" aria-label={t.items}>
                    {o.items.map((it, i) => (
                      <li key={i} className="flex items-center gap-3 text-sm">
                        {it.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`/img/${it.image}`} alt="" className="w-10 h-10 shrink-0 rounded-[8px] object-cover" />
                        )}
                        <span className="flex-1 min-w-0">
                          {it.name}
                          {Object.values(it.choices).length > 0 && (
                            <span className="text-muted"> ({Object.values(it.choices).join(sep)})</span>
                          )}
                        </span>
                        <span className="text-muted shrink-0">{f(t.qty, { qty: it.qty })}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Label + a value that wraps under itself, so long addresses stay inside the card.
                      Phones: a soft inset block separates the details from the items. */}
                  <dl className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm rounded-[16px] bg-paper/70 p-3 sm:bg-transparent sm:p-0">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-muted shrink-0">{t.phone}</dt>
                      <dd className="min-w-0 flex flex-wrap items-center gap-2">
                        <span dir="ltr">{displayPhone(o.phone)}</span>
                        {isBlocked && <span className="rounded-full bg-bad/10 text-bad px-2 text-xs font-semibold">{tt.blockedBadge}</span>}
                      </dd>
                    </div>
                    <div className="flex gap-2"><dt className="text-muted shrink-0">{t.address}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{m.common.governorates[o.governorate] ?? o.governorate}{sep}{o.address}</dd></div>
                    {o.landmark && (
                      <div className="flex gap-2"><dt className="text-muted shrink-0">{tt.landmark}</dt><dd dir="auto" className="min-w-0 [overflow-wrap:anywhere]">{o.landmark}</dd></div>
                    )}
                    <div className="flex gap-2"><dt className="text-muted shrink-0">{t.payment}</dt><dd className="min-w-0">{o.payment_method === "wayl" ? f(t.paymentOnline, { status: m.common.paymentStatus[o.payment_status] ?? o.payment_status }) : o.payment_method === "transfer" ? f(m.merchant.transfer.payment, { status: transferStatus(o, m) }) : t.paymentCod}</dd></div>
                    <div className="flex gap-2"><dt className="text-muted shrink-0">{t.delivery}</dt><dd className="min-w-0">{money(o.delivery_fee, locale)}</dd></div>
                    {o.discount > 0 && (
                      <div className="flex gap-2">
                        <dt className="text-muted shrink-0">{tt.discount}</dt>
                        <dd className="min-w-0">
                          {/* Shown as a minus in both directions: the amount is isolated LTR. */}
                          <bdi dir="ltr">−{money(o.discount, locale)}</bdi>
                          {o.coupon_code && (
                            <span className="text-muted">
                              {sep}
                              {couponPre}
                              <bdi dir="ltr" className="font-medium text-ink">{o.coupon_code}</bdi>
                              {couponPost}
                            </span>
                          )}
                        </dd>
                      </div>
                    )}
                    {o.note && <div className="flex gap-2 sm:col-span-2"><dt className="text-muted shrink-0">{t.note}</dt><dd dir="auto" className="min-w-0 [overflow-wrap:anywhere]">{o.note}</dd></div>}
                  </dl>

                  {o.payment_method === "transfer" && <TransferReceipt o={o} />}

                  {/* Courier: a picker while the order is still open; afterwards just who took it. */}
                  {o.status === "delivered" || o.status === "cancelled" ? (
                    o.courier_id && courierName.has(o.courier_id) && (
                      <p className="mt-3 text-sm text-muted">{f(tc.assign.current, { name: courierName.get(o.courier_id) ?? "" })}</p>
                    )
                  ) : (
                    (activeCouriers.length > 0 || o.courier_id) && (
                      <form key={o.courier_id ?? ""} action={assignCourier} className="mt-4 flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={o.id} />
                        <label className="text-sm text-muted shrink-0" htmlFor={`cr-${o.id}`}>{tc.assign.label}</label>
                        <select id={`cr-${o.id}`} name="courier" defaultValue={o.courier_id ?? ""} className="input min-h-11 sm:min-h-10 py-1 flex-1 min-w-0 sm:flex-none sm:w-auto">
                          <option value="">{tc.assign.none}</option>
                          {couriers
                            .filter((c) => c.active || c.id === o.courier_id)
                            .map((c) => (
                              <option key={c.id} value={c.id}>{c.active ? c.name : `${c.name} (${tc.inactive})`}</option>
                            ))}
                        </select>
                        <button className="btn btn-sm btn-quiet shrink-0 max-sm:min-h-11">{tc.assign.save}</button>
                      </form>
                    )
                  )}

                  {/* Phones: messaging the customer is the main action, full width on top; the status picker fills the row under it.
                      From sm: status on the start side, WhatsApp on the end side. */}
                  <div className="mt-5 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                    {/* Keyed by status: after a change the picker remounts showing the saved status (React resets the
                        old form to its first default after the action, which would show the previous status). */}
                    <form key={o.status} action={setStatus} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={o.id} />
                      <label className="sr-only" htmlFor={`st-${o.id}`}>{t.statusLabel}</label>
                      <select id={`st-${o.id}`} name="status" defaultValue={o.status} className="input min-h-11 sm:min-h-10 py-1 flex-1 min-w-0 sm:flex-none sm:w-auto">
                        {STATUSES.map((k) => (
                          <option key={k} value={k}>{m.common.orderStatus[k]}</option>
                        ))}
                      </select>
                      <button className="btn btn-sm btn-quiet shrink-0 max-sm:min-h-11">{t.updateStatus}</button>
                    </form>
                    <a
                      href={wa}
                      target="_blank"
                      rel="noopener"
                      aria-label={f(t.messageCustomerAria, { name: o.customer_name })}
                      className="btn btn-sm bg-[#16794a] text-white hover:bg-[#11643c] max-sm:min-h-11 sm:ms-auto"
                    >
                      {t.messageCustomer}
                    </a>
                  </div>

                  {/* Fake orders: flag + cancel (and optionally block) in one step; undo and block stay one tap away. */}
                  {o.flagged ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {!isBlocked && (
                        <form action={blockOrderPhone}>
                          <input type="hidden" name="id" value={o.id} />
                          <button
                            className="btn btn-sm btn-quiet text-bad max-sm:min-h-11"
                            aria-label={f(tt.fake.blockAria, { phone: displayPhone(o.phone) })}
                          >
                            {tt.fake.block}
                          </button>
                        </form>
                      )}
                      <form action={unflagOrder}>
                        <input type="hidden" name="id" value={o.id} />
                        <button className="min-h-11 px-2 text-sm text-muted underline hover:text-ink">{tt.fake.undo}</button>
                      </form>
                    </div>
                  ) : (
                    <details className="mt-2 group">
                      <summary className="inline-flex min-h-11 items-center cursor-pointer text-sm text-bad font-medium list-none [&::-webkit-details-marker]:hidden">
                        {tt.fake.open}
                      </summary>
                      <form action={markFake} className="mt-2 grid gap-3 rounded-[16px] bg-bad/5 ring-1 ring-bad/25 p-3 sm:p-4">
                        <input type="hidden" name="id" value={o.id} />
                        <p className="text-sm">{tt.fake.note}</p>
                        {isBlocked ? (
                          <p className="text-sm text-muted">{tt.blockedBadge}</p>
                        ) : (
                          <>
                            <label className="flex items-center gap-3 text-sm min-h-11 cursor-pointer">
                              <input type="checkbox" name="block" defaultChecked className="w-5 h-5 shrink-0 accent-[var(--color-bad)]" />
                              {tt.fake.blockToo}
                            </label>
                            <label className="field">
                              <span className="text-sm">{tt.fake.reason}</span>
                              <input
                                name="reason"
                                maxLength={200}
                                placeholder={f(tt.fake.defaultReason, { ref: o.ref })}
                                className="input"
                              />
                            </label>
                          </>
                        )}
                        <button className="btn btn-sm bg-bad text-white hover:opacity-90 dark:text-[#1b1530] justify-self-start max-sm:w-full max-sm:min-h-11">
                          {tt.fake.confirm}
                        </button>
                      </form>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
          <SelectionBar couriers={activeCouriers.map((c) => ({ id: c.id, name: c.name }))} />
        </SelectionProvider>
      )}
    </div>
  );
}
