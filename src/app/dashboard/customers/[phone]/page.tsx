import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { count as plural, dateFmt, f, money, num, type CountForms } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Order } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { planFeatures } from "@/lib/plan";
import { Badge, BTN_WHATSAPP, Icon, PageHeader, toneOf } from "../../_ui/kit";

type P = { params: Promise<{ phone: string }> };
const PHONE = /^9647\d{9}$/;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { m } = await getI18n();
  const { phone } = await params;
  return { title: PHONE.test(phone) ? `${displayPhone(phone)} · ${m.dashboard.customers.title}` : m.dashboard.customers.title };
}

type Row = Pick<Order, "id" | "ref" | "customer_name" | "governorate" | "items" | "total" | "status" | "created_at"> & { blocked: boolean };

/** One customer (one phone on this store): their figures and every order, newest first. Pro / trial; owner and staff. */
export default async function CustomerPage({ params }: P) {
  const { store } = await requireStore();
  if (!planFeatures(store).customers) redirect("/dashboard/customers");
  const { phone } = await params;
  if (!PHONE.test(phone)) notFound();
  const { m, locale } = await getI18n();
  const t = m.dashboard.customers;
  const count = (forms: CountForms, n: number) => plural(n, forms, locale);

  const orders = await sql<Row[]>`
    select id, ref, customer_name, governorate, items, total, status, created_at,
           exists (select 1 from blocked_phones b where b.store_id = ${store.id} and b.phone = ${phone}) as blocked
    from orders where store_id = ${store.id} and phone = ${phone}
    order by created_at desc
    limit 300`;
  if (!orders.length) notFound();

  const latest = orders[0];
  const live = orders.filter((o) => o.status !== "cancelled");
  const spent = live.reduce((s, o) => s + o.total, 0);
  const day = dateFmt(locale, { dateStyle: "medium" });
  const first = orders[orders.length - 1];
  const name = latest.customer_name || displayPhone(phone);
  const gov = m.common.governorates[latest.governorate] ?? latest.governorate;

  const tiles = [
    { key: "orders", label: t.detail.orders, value: num(live.length, locale) },
    { key: "spent", label: t.detail.spent, value: money(spent, locale) },
    { key: "avg", label: t.detail.avg, value: live.length ? money(spent / live.length, locale) : "—" },
  ];

  return (
    <div className="grid gap-6 md:gap-8">
      <PageHeader
        back={{ href: "/dashboard/customers", label: t.detail.back }}
        title={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            {name}
            {latest.blocked && <Badge tone="bad">{t.blocked}</Badge>}
          </span>
        }
        sub={
          <>
            <bdi dir="ltr" className="tabular-nums">
              {displayPhone(phone)}
            </bdi>
            {gov && <> · {gov}</>} · {f(t.detail.since, { date: day.format(new Date(first.created_at)) })}
          </>
        }
        actions={
          !latest.blocked && (
            <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer" className={`btn btn-sm ${BTN_WHATSAPP}`}>
              <Icon name="chat" />
              {t.detail.whatsapp}
            </a>
          )
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {tiles.map((s) => (
          <div key={s.key} className={`panel p-4 md:p-5 min-w-0 flex flex-col ${s.key === "avg" ? "col-span-2 md:col-span-1" : ""}`}>
            <div className="text-sm text-muted leading-snug">{s.label}</div>
            <div className="mt-auto pt-2 text-xl md:text-2xl font-bold leading-tight tabular-nums [overflow-wrap:anywhere]">{s.value}</div>
          </div>
        ))}
      </div>

      <section aria-labelledby="cust-orders" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="cust-orders" className="text-lg md:text-xl font-semibold">
            {t.detail.ordersTitle}
          </h2>
          <Link
            href={`/dashboard/orders?q=${phone.slice(3)}`}
            className="text-bayo text-sm font-medium min-h-11 inline-flex items-center gap-1 px-1 hover:underline underline-offset-4"
          >
            {t.detail.allOrders}
            <Icon name="chevron" className="w-4 h-4" flip />
          </Link>
        </div>
        <ul className="panel divide-y divide-line overflow-hidden">
          {orders.map((o) => (
            <li key={o.id}>
              <Link
                href={`/dashboard/orders?q=${encodeURIComponent(o.ref)}#${encodeURIComponent(o.ref)}`}
                className="flex items-center gap-3 px-4 md:px-5 py-3.5 transition-colors duration-(--dur-fast) motion-reduce:transition-none hover:bg-paper/60 active:bg-paper focus-visible:-outline-offset-2"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <bdi dir="ltr" className="font-semibold tabular-nums">
                      {o.ref}
                    </bdi>
                    <Badge tone={toneOf("order", o.status)} dot={o.status === "new"}>
                      {m.common.orderStatus[o.status] ?? o.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted truncate">
                    {day.format(new Date(o.created_at))} · {count(m.dashboard.homeExtra.pieces, o.items.reduce((s, i) => s + i.qty, 0))}
                  </p>
                </div>
                <span className={`shrink-0 font-semibold tabular-nums whitespace-nowrap ${o.status === "cancelled" ? "line-through text-muted" : ""}`}>
                  {money(o.total, locale)}
                </span>
                <Icon name="chevron" className="w-4 h-4 text-muted max-sm:hidden" flip />
              </Link>
            </li>
          ))}
        </ul>
        {orders.length > live.length && <p className="text-xs text-muted">{t.detail.cancelledNote}</p>}
      </section>
    </div>
  );
}
