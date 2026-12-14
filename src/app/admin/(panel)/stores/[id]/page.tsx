import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Order, type Store } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { getSettings, storeAccess } from "@/lib/platform";
import { extendTrial, impersonate, suspendStore, unsuspendStore } from "../../../actions";
import { DeleteStoreForm, NoteForm, PaymentForm, ResetPasswordForm, SlugForm } from "../../../forms";
import { plural, StoreBadge } from "../../../ui";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { m }] = await Promise.all([params, getI18n()]);
  if (!/^[0-9a-f-]{36}$/.test(id)) return { title: m.admin.nav.stores };
  const [s] = await sql<{ name: string }[]>`select name from stores where id = ${id}`;
  return { title: s?.name ?? m.admin.nav.stores };
}

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="panel p-5 md:p-6">
      <h2 id={id} className="text-lg font-bold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function StoreDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [store] = await sql<(Store & { phone: string | null; owner: string | null; owner_since: Date | null })[]>`
    select s.*, u.phone, u.name as owner, u.created_at as owner_since
    from stores s left join users u on u.store_id = s.id where s.id = ${id} limit 1`;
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

  return (
    <div className="grid gap-6">
      <nav aria-label={t.breadcrumb}>
        <Link href="/admin/stores" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          {/* Points to the start side: left in English, right in Arabic and Kurdish. */}
          <svg viewBox="0 0 24 24" className="w-4 h-4 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 18l-6-6 6-6" />
          </svg>
          {t.back}
        </Link>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold">{store.name}</h1>
            <StoreBadge store={store} />
          </div>
          <p className="text-muted mt-1">
            <span dir="ltr">/s/{store.slug}</span> · {f(t.joined, { date: fmtDate.format(new Date(store.created_at)) })}
          </p>
          {access.state === "suspended" && store.suspended_reason && (
            <p className="mt-2 text-sm text-bad">{f(t.suspendedReason, { reason: store.suspended_reason })}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/s/${store.slug}`} target="_blank" rel="noopener" className="btn btn-sm btn-ghost">{t.openStore}</a>
          <form action={impersonate}>
            <input type="hidden" name="storeId" value={store.id} />
            <button className="btn btn-sm btn-primary">{t.impersonate}</button>
          </form>
        </div>
      </header>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="panel p-5">
          <p className="text-sm text-muted">{t.owner}</p>
          <p className="mt-1 font-semibold">{store.owner ?? "—"}</p>
          {store.phone && (
            <p className="mt-1 flex items-center gap-3 text-sm">
              <span dir="ltr">{displayPhone(store.phone)}</span>
              <a href={`https://wa.me/${store.phone}`} target="_blank" rel="noopener" className="text-bayo font-medium hover:underline underline-offset-4">{t.whatsapp}</a>
            </p>
          )}
          {store.instagram && <p className="mt-1 text-sm text-muted"><span dir="ltr">@{store.instagram}</span></p>}
        </div>
        <div className="panel p-5">
          <p className="text-sm text-muted">{t.subscription}</p>
          <p className="mt-1 font-semibold">{plan(store.plan)}</p>
          <p className="mt-1 text-sm text-muted">{endsAt ? f(t.endsOn, { date: fmtDate.format(new Date(endsAt)) }) : t.noEnd}</p>
        </div>
        <div className="panel p-5">
          <p className="text-sm text-muted">{t.activity}</p>
          <p className="mt-1 font-semibold">{plural(stats.orders, c.orders, locale)} · {money(Number(stats.gmv), locale)}</p>
          <p className="mt-1 text-sm text-muted">
            {f(t.last30, { n: plural(stats.d30, c.orders, locale) })} · {f(t.visible, { visible: n(stats.visible), products: n(stats.products) })}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="grid gap-6">
          <Section title={t.payTitle} id="pay">
            <p className="text-sm text-muted mb-4">{t.payHelp}</p>
            <PaymentForm storeId={store.id} plan={store.plan} prices={{ basic: settings.price_basic, pro: settings.price_pro }} />
          </Section>

          <Section title={t.trialTitle} id="trial">
            <p className="text-sm text-muted mb-3">{t.trialHelp}</p>
            <div className="flex flex-wrap gap-2">
              {[3, 7, 14, 30].map((d) => (
                <form key={d} action={extendTrial}>
                  <input type="hidden" name="storeId" value={store.id} />
                  <input type="hidden" name="days" value={d} />
                  <button className="btn btn-sm btn-ghost"><bdi>+{plural(d, c.days, locale)}</bdi></button>
                </form>
              ))}
            </div>
          </Section>

          <Section title={t.suspendTitle} id="suspend">
            {store.status === "suspended" ? (
              <form action={unsuspendStore} className="grid gap-3">
                <input type="hidden" name="storeId" value={store.id} />
                <p className="text-sm text-muted">{t.suspendedNow}</p>
                <button className="btn btn-sm btn-primary justify-self-start">{t.unsuspend}</button>
              </form>
            ) : (
              <form action={suspendStore} className="grid gap-3">
                <input type="hidden" name="storeId" value={store.id} />
                <p className="text-sm text-muted">{t.suspendHelp}</p>
                <input name="reason" className="input" placeholder={t.reasonPlaceholder} maxLength={200} />
                <button className="btn btn-sm justify-self-start bg-bad text-white dark:text-paper hover:opacity-90">{t.suspend}</button>
              </form>
            )}
          </Section>
        </div>

        <div className="grid gap-6">
          <Section title={t.ordersTitle} id="orders">
            {orders.length === 0 ? (
              <p className="text-sm text-muted">{t.noOrders}</p>
            ) : (
              <ul className="divide-y divide-line -my-2">
                {orders.map((o) => (
                  <li key={o.id} className="py-2.5 flex items-center gap-3 text-sm">
                    <span className="font-medium" dir="ltr">{o.ref}</span>
                    <span className="text-muted truncate">{o.customer_name} · {m.common.governorates[o.governorate] ?? o.governorate}</span>
                    <span className="ms-auto whitespace-nowrap">{money(o.total, locale)}</span>
                    <span className="text-xs text-muted whitespace-nowrap">{m.common.orderStatus[o.status] ?? o.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={t.paymentsTitle} id="payments">
            {payments.length === 0 ? (
              <p className="text-sm text-muted">{t.noPayments}</p>
            ) : (
              <ul className="divide-y divide-line -my-2">
                {payments.map((p) => (
                  <li key={p.id} className="py-2.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{money(p.amount, locale)}</span>
                    <span className="text-muted">{plan(p.plan)} · {plural(p.months, c.months, locale)} · {method(p.method)}</span>
                    <span className="ms-auto text-xs text-muted">{fmtDate.format(new Date(p.paid_at))}{p.admin ? ` · ${p.admin}` : ""}</span>
                    {p.note && <span className="w-full text-xs text-muted">{p.note}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={t.notesTitle} id="notes">
            <div className="grid gap-5">
              <NoteForm storeId={store.id} note={store.admin_note} />
              <SlugForm storeId={store.id} slug={store.slug} />
            </div>
          </Section>

          <Section title={t.pwTitle} id="pw">
            <ResetPasswordForm storeId={store.id} />
          </Section>

          <Section title={t.logTitle} id="log">
            {log.length === 0 ? (
              <p className="text-sm text-muted">{t.noLog}</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {log.map((l) => (
                  <li key={l.id} className="flex flex-wrap gap-x-2">
                    <span className="font-medium">{l.admin ?? "—"}</span>
                    <span>{m.admin.audit[l.action] ?? l.action}</span>
                    <span className="ms-auto text-xs text-muted">{fmtDateTime.format(new Date(l.created_at))}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <section aria-labelledby="danger" className="panel p-5 md:p-6 ring-1 ring-bad/30">
        <h2 id="danger" className="text-lg font-bold text-bad">{t.dangerTitle}</h2>
        <div className="mt-3 max-w-xl">
          <DeleteStoreForm storeId={store.id} slug={store.slug} />
        </div>
      </section>
    </div>
  );
}
