import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Order, type Store } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { getSettings, storeAccess } from "@/lib/platform";
import { extendTrial, impersonate } from "../../../actions";
import { DeleteStoreForm, NoteForm, PaymentForm, ResetPasswordForm, SlugForm, SuspendForm } from "../../../forms";
import { iconProps, TONES } from "../../../tones";
import { auditDetail, OrderBadge, paymentNote, plural, StoreBadge } from "../../../ui";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { m }] = await Promise.all([params, getI18n()]);
  if (!/^[0-9a-f-]{36}$/.test(id)) return { title: m.admin.nav.stores };
  const [s] = await sql<{ name: string }[]>`select name from stores where id = ${id}`;
  return { title: s?.name ?? m.admin.nav.stores };
}

function Section({ title, children, id, help }: { title: string; children: React.ReactNode; id?: string; help?: string }) {
  return (
    <section aria-labelledby={id} className="panel p-5 md:p-6">
      <h2 id={id} className="text-lg font-bold">{title}</h2>
      {help && <p className="mt-1.5 text-sm text-muted">{help}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** One fact in the summary header: muted label, the value, one muted line under it. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 px-5 md:px-6 py-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 grid gap-0.5">{children}</dd>
    </div>
  );
}

export default async function StoreDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [store] = await sql<(Store & { phone: string | null; owner: string | null; owner_since: Date | null })[]>`
    select s.*, u.phone, u.name as owner, u.created_at as owner_since
    from stores s left join users u on u.store_id = s.id and u.role = 'owner' where s.id = ${id} limit 1`;
  if (!store) notFound();

  const [{ m, locale }, settings, [stats], orders, payments, log] = await Promise.all([
    getI18n(),
    getSettings(),
    sql<{ products: number; visible: number; orders: number; gmv: number; d30: number }[]>`
      select (select count(*)::int from products where store_id = ${id}) as products,
             (select count(*)::int from products where store_id = ${id} and is_visible) as visible,
             (select count(*)::int from orders where store_id = ${id}) as orders,
             (select coalesce(sum(total), 0)::bigint from orders where store_id = ${id} and status <> 'cancelled') as gmv,
             (select count(*)::int from orders where store_id = ${id} and created_at > now() - interval '30 days') as d30`,
    sql<Order[]>`select * from orders where store_id = ${id} order by created_at desc limit 8`,
    sql<{ id: string; plan: string; months: number; amount: number; method: string; note: string; paid_at: Date; admin: string | null }[]>`
      select p.*, a.name as admin from subscription_payments p left join admins a on a.id = p.admin_id
      where p.store_id = ${id} order by p.paid_at desc`,
    sql<{ id: string; action: string; detail: Record<string, unknown>; created_at: Date; admin: string | null }[]>`
      select l.id, l.action, l.detail, l.created_at, a.name as admin from admin_audit l left join admins a on a.id = l.admin_id
      where l.target_type = 'store' and l.target_id = ${id} order by l.created_at desc limit 15`,
  ]);
  const access = storeAccess(store);
  const endsAt = store.plan === "trial" ? store.trial_ends_at : store.plan_ends_at;
  const t = m.admin.store;
  const c = m.admin.count;
  const n = (v: number) => num(v, locale);
  const fmtDate = dateFmt(locale);
  const fmtDateTime = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const plan = (p: string) => m.common.plans[p] ?? p;
  const method = (k: string) => m.admin.methods[k] ?? k;
  const x = m.admin.fixes;
  const paid = store.plan !== "trial";
  const dayButtons = (label: (d: number) => string) => (
    <div className="flex flex-wrap gap-2">
      {[3, 7, 14, 30].map((d) => (
        <form key={d} action={extendTrial}>
          <input type="hidden" name="storeId" value={store.id} />
          <input type="hidden" name="days" value={d} />
          <button className="btn btn-sm btn-quiet min-h-11 tabular-nums active:scale-[0.98] motion-reduce:active:scale-100"><bdi>{label(d)}</bdi></button>
        </form>
      ))}
    </div>
  );

  const external = (
    <svg {...iconProps} className="w-4 h-4 rtl:-scale-x-100">
      <path d="M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5" />
    </svg>
  );

  return (
    <div className="grid gap-6">
      <nav aria-label={t.breadcrumb} className="-mb-3">
        <Link href="/admin/stores" className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-muted hover:text-ink transition-colors duration-(--dur-fast)">
          {/* Points to the start side: left in English, right in Arabic and Kurdish. */}
          <svg {...iconProps} className="w-4 h-4 rtl:-scale-x-100">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          {t.back}
        </Link>
      </nav>

      {/* Summary: who this is and where it stands, with the two everyday actions. The facts sit in the same panel. */}
      <header className="panel">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 p-5 md:p-6">
          <div className="flex items-start gap-4 min-w-0">
            <span className="grid place-items-center w-14 h-14 shrink-0 rounded-[20px] bg-chip text-xl font-bold display" aria-hidden>
              {store.name.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-2xl sm:text-3xl font-bold">{store.name}</h1>
                <StoreBadge store={store} />
              </div>
              <p className="text-sm text-muted mt-1 tabular-nums">
                <bdi dir="ltr">/s/{store.slug}</bdi> · {f(t.joined, { date: fmtDate.format(new Date(store.created_at)) })}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            <a href={`/s/${store.slug}`} target="_blank" rel="noopener" className="btn btn-sm btn-quiet min-h-11 max-sm:flex-1 active:scale-[0.98] motion-reduce:active:scale-100">
              {t.openStore}
              {external}
              <span className="sr-only"> {m.admin.newTab}</span>
            </a>
            <form action={impersonate} className="max-sm:flex-1 flex">
              <input type="hidden" name="storeId" value={store.id} />
              <button className="btn btn-sm btn-primary min-h-11 w-full active:scale-[0.98] motion-reduce:active:scale-100">{t.impersonate}</button>
            </form>
          </div>
        </div>
        {access.state === "suspended" && store.suspended_reason && (
          <p className={`mx-5 md:mx-6 mb-5 flex items-start gap-2.5 rounded-[12px] px-4 py-3 text-sm font-medium ${TONES.bad}`}>
            <svg {...iconProps} className="w-5 h-5 shrink-0 mt-px">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7.5v5.5M12 16.5v.01" />
            </svg>
            <span>{f(t.suspendedReason, { reason: store.suspended_reason })}</span>
          </p>
        )}
        <dl className="grid lg:grid-cols-3 border-t border-line divide-y lg:divide-y-0 lg:divide-x divide-line">
          <Fact label={t.owner}>
            <span className="font-semibold">{store.owner ?? "—"}</span>
            {store.phone && (
              <span className="flex flex-wrap items-center gap-x-3 text-sm">
                <bdi dir="ltr" className="tabular-nums">{displayPhone(store.phone)}</bdi>
                <a href={`https://wa.me/${store.phone}`} target="_blank" rel="noopener" className="inline-flex items-center min-h-11 -my-2.5 text-bayo font-medium underline decoration-transparent hover:decoration-current underline-offset-4 transition-[text-decoration-color] duration-(--dur-fast)">
                  {t.whatsapp}
                  <span className="sr-only"> {m.admin.newTab}</span>
                </a>
              </span>
            )}
            {store.instagram && <span className="text-sm text-muted"><bdi dir="ltr">@{store.instagram}</bdi></span>}
          </Fact>
          <Fact label={t.subscription}>
            <span className="font-semibold">{plan(store.plan)}</span>
            <span className="text-sm text-muted tabular-nums">{endsAt ? f(t.endsOn, { date: fmtDate.format(new Date(endsAt)) }) : t.noEnd}</span>
          </Fact>
          <Fact label={t.activity}>
            <span className="font-semibold tabular-nums">{plural(stats.orders, c.orders, locale)} · {money(Number(stats.gmv), locale)}</span>
            <span className="text-sm text-muted tabular-nums">
              {f(t.last30, { n: plural(stats.d30, c.orders, locale) })} · {f(t.visible, { visible: n(stats.visible), products: n(stats.products) })}
            </span>
          </Fact>
        </dl>
      </header>

      {/* Start column: the subscription (money in, trial, history). End column: what the store did and admin tools. */}
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="grid gap-6 min-w-0">
          <Section title={t.payTitle} id="pay" help={t.payHelp}>
            <PaymentForm storeId={store.id} plan={store.plan} prices={{ basic: settings.price_basic, pro: settings.price_pro }} />
          </Section>

          {/* Trial stores get more trial days; paid stores get free days on the paid period (the plan never goes back to trial). */}
          {paid ? (
            <Section title={x.freeTitle} id="trial" help={store.plan_ends_at ? f(x.freeHelp, { plan: plan(store.plan) }) : x.freeNoEnd}>
              {store.plan_ends_at && dayButtons((d) => f(x.freeButton, { days: plural(d, c.days, locale) }))}
            </Section>
          ) : (
            <Section title={t.trialTitle} id="trial" help={t.trialHelp}>
              {dayButtons((d) => `+${plural(d, c.days, locale)}`)}
            </Section>
          )}

          <Section title={t.paymentsTitle} id="payments">
            {payments.length === 0 ? (
              <p className="text-sm text-muted">{t.noPayments}</p>
            ) : (
              <ul className="divide-y divide-line -my-3">
                {payments.map((p) => (
                  <li key={p.id} className="py-3 text-sm flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="font-semibold tabular-nums">{money(p.amount, locale)}</span>
                    <span className="text-muted">{plan(p.plan)} · {plural(p.months, c.months, locale)} · {method(p.method)}</span>
                    <span className="ms-auto text-xs text-muted tabular-nums">{fmtDate.format(new Date(p.paid_at))}{p.admin ? ` · ${p.admin}` : ""}</span>
                    {paymentNote(p.note, p.method, x.noteCodes) && <span className="w-full text-xs text-muted">{paymentNote(p.note, p.method, x.noteCodes)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="grid gap-6 min-w-0">
          <Section title={t.ordersTitle} id="orders">
            {orders.length === 0 ? (
              <p className="text-sm text-muted">{t.noOrders}</p>
            ) : (
              <ul className="divide-y divide-line -my-3">
                {orders.map((o) => (
                  <li key={o.id} className="py-3 grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm">
                    <span className="min-w-0 truncate">
                      <bdi dir="ltr" className="font-semibold tabular-nums">{o.ref}</bdi>
                      <span className="text-muted"> · {o.customer_name} · {m.common.governorates[o.governorate] ?? o.governorate}</span>
                    </span>
                    <span className="font-medium whitespace-nowrap tabular-nums">{money(o.total, locale)}</span>
                    <span className="col-span-2"><OrderBadge status={o.status} /></span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={t.notesTitle} id="notes">
            <div className="grid gap-6">
              <NoteForm storeId={store.id} note={store.admin_note} />
              <div className="border-t border-line pt-5">
                <SlugForm storeId={store.id} slug={store.slug} />
              </div>
            </div>
          </Section>

          <Section title={t.pwTitle} id="pw">
            <ResetPasswordForm storeId={store.id} />
          </Section>

          <Section title={t.logTitle} id="log">
            {log.length === 0 ? (
              <p className="text-sm text-muted">{t.noLog}</p>
            ) : (
              <ul className="divide-y divide-line -my-2.5 text-sm">
                {log.map((l) => (
                  <li key={l.id} className="py-2.5 flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium">{l.admin ?? "—"}</span>
                    <span className="text-muted">{m.admin.audit[l.action] ?? l.action}</span>
                    <span className="ms-auto text-xs text-muted tabular-nums">{fmtDateTime.format(new Date(l.created_at))}</span>
                    {auditDetail(l.action, l.detail, m, locale) && <span className="w-full text-xs text-muted tabular-nums">{auditDetail(l.action, l.detail, m, locale)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      {/* Danger zone: set apart from everything else (space, red hairline, red label); suspend can be undone, delete cannot. */}
      <section aria-labelledby="danger-zone" className="mt-6 rounded-[28px] border border-bad/40 bg-surface">
        <h2 id="danger-zone" className="flex items-center gap-2 px-5 md:px-6 py-3.5 border-b border-bad/25 text-sm font-semibold text-bad">
          <svg {...iconProps} className="w-[18px] h-[18px]">
            <path d="M12 4.5 3.5 19h17zM12 10v4.5M12 17v.01" />
          </svg>
          {t.dangerZone}
        </h2>
        <div className="grid lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-line">
          <div className="p-5 md:p-6" role="group" aria-labelledby="suspend">
            <h3 id="suspend" className="font-bold">{t.suspendTitle}</h3>
            <div className="mt-3">
              <SuspendForm storeId={store.id} storeName={store.name} suspended={store.status === "suspended"} />
            </div>
          </div>
          <div className="p-5 md:p-6" role="group" aria-labelledby="danger">
            <h3 id="danger" className="font-bold">{t.dangerTitle}</h3>
            <div className="mt-3">
              <DeleteStoreForm storeId={store.id} slug={store.slug} />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
