import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { requireStore } from "@/lib/auth";
import { sql, type Order } from "@/lib/db";
import type { Metadata } from "next";
import { displayPhone } from "@/lib/iraq";
import { getI18n } from "@/i18n/server";
import { dateFmt, f, money } from "@/i18n/format";
import { setOrderStatus } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.merchant.orders.title };
}

const STATUSES = ["new", "confirmed", "shipped", "delivered", "cancelled"] as const;

export default async function Orders({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.merchant.orders;
  const { s = "" } = await searchParams;
  const status = (STATUSES as readonly string[]).includes(s) ? s : "";
  const filters = [{ key: "", label: t.all }, ...STATUSES.map((k) => ({ key: k, label: m.common.orderStatus[k] }))];
  const fmt = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const sep = m.merchant.listSep;
  const orders = status
    ? await sql<Order[]>`select * from orders where store_id = ${store.id} and status = ${status} order by created_at desc limit 200`
    : await sql<Order[]>`select * from orders where store_id = ${store.id} order by created_at desc limit 200`;

  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      {/* Phones: one scrolling row that runs to the screen edges (no scrollbar); from md the filters wrap. */}
      <nav
        aria-label={t.filtersLabel}
        className="mt-5 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1 -mx-5 px-5 scroll-px-5 md:mx-0 md:px-0 md:flex-wrap md:overflow-visible"
      >
        {filters.map((x) => (
          <Link
            key={x.key}
            href={x.key ? `/dashboard/orders?s=${x.key}` : "/dashboard/orders"}
            aria-current={status === x.key ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 h-11 md:h-10 grid place-items-center text-sm font-medium whitespace-nowrap ${
              status === x.key ? "bg-ink text-paper dark:bg-bayo-solid dark:text-white" : "bg-surface ring-1 ring-line hover:bg-chip"
            }`}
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
          <p className="mt-4 text-muted max-w-md mx-auto leading-relaxed">{status ? t.emptyFiltered : t.empty}</p>
          {/* No orders at all: the next step is sharing the store link, so offer it right here. */}
          {!status && (
            <CopyButton
              text={`${process.env.APP_URL ?? ""}/s/${store.slug}`}
              label={m.dashboard.home.copyLink}
              done={m.dashboard.home.linkCopied}
              className="btn btn-primary mt-6 max-sm:w-full"
            />
          )}
        </div>
      ) : (
        <ul className="mt-6 grid gap-4">
          {orders.map((o) => {
            const wa = `https://wa.me/${o.phone}?text=${encodeURIComponent(
              f(t.waMessage, { name: o.customer_name, ref: o.ref, store: store.name, total: money(o.total, locale) }),
            )}`;
            return (
              <li key={o.id} id={o.ref} className="panel p-4 sm:p-5 scroll-mt-24">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h2 className="text-lg font-semibold leading-snug [overflow-wrap:anywhere]">{o.customer_name}</h2>
                      <span className="text-sm text-muted" dir="ltr">#{o.ref}</span>
                    </div>
                    <p className="text-sm text-muted">{fmt.format(new Date(o.created_at))}</p>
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
                  <div className="flex gap-2"><dt className="text-muted shrink-0">{t.phone}</dt><dd dir="ltr" className="min-w-0">{displayPhone(o.phone)}</dd></div>
                  <div className="flex gap-2"><dt className="text-muted shrink-0">{t.address}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{m.common.governorates[o.governorate] ?? o.governorate}{sep}{o.address}</dd></div>
                  <div className="flex gap-2"><dt className="text-muted shrink-0">{t.payment}</dt><dd className="min-w-0">{o.payment_method === "wayl" ? f(t.paymentOnline, { status: m.common.paymentStatus[o.payment_status] ?? o.payment_status }) : t.paymentCod}</dd></div>
                  <div className="flex gap-2"><dt className="text-muted shrink-0">{t.delivery}</dt><dd className="min-w-0">{money(o.delivery_fee, locale)}</dd></div>
                  {o.note && <div className="flex gap-2 sm:col-span-2"><dt className="text-muted shrink-0">{t.note}</dt><dd dir="auto" className="min-w-0 [overflow-wrap:anywhere]">{o.note}</dd></div>}
                </dl>

                {/* Phones: messaging the customer is the main action, full width on top; the status picker fills the row under it.
                    From sm: status on the start side, WhatsApp on the end side. */}
                <div className="mt-5 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                  <form action={setOrderStatus} className="flex items-center gap-2">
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
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
