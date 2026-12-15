import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, f, money } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/admin";
import { sql } from "@/lib/db";
import type { SubscriptionRequest } from "@/app/dashboard/billing/platform";
import { Empty, plural } from "../../ui";
import { RequestActions } from "./RequestActions";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.requests.title };
}

type Row = SubscriptionRequest & { store: string; slug: string };

const TONE: Record<SubscriptionRequest["status"], string> = {
  pending: "bg-[#fff3c4] text-[#7a5a00] dark:bg-[#3d3210] dark:text-[#ffd96b]",
  paid: "bg-[#e3f4ec] text-[#14653f] dark:bg-[#143a2b] dark:text-[#8ee6b9]",
  failed: "bg-[#fbe4e8] text-[#9b1c33] dark:bg-[#431823] dark:text-[#ffa3b2]",
  rejected: "bg-[#fbe4e8] text-[#9b1c33] dark:bg-[#431823] dark:text-[#ffa3b2]",
  cancelled: "bg-chip text-muted",
};

export default async function Requests({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  await requireAdmin();
  const { done } = await searchParams;
  const [{ m, locale }, pending, recent] = await Promise.all([
    getI18n(),
    sql<Row[]>`
      select r.*, s.name as store, s.slug from subscription_requests r join stores s on s.id = r.store_id
      where r.method = 'transfer' and r.status = 'pending'
      order by r.created_at asc limit 200`,
    sql<Row[]>`
      select r.*, s.name as store, s.slug from subscription_requests r join stores s on s.id = r.store_id
      where not (r.method = 'transfer' and r.status = 'pending')
      order by r.created_at desc limit 100`,
  ]);
  const t = m.admin.requests;
  const c = m.admin.count;
  const fmt = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const planName = (p: string) => m.common.plans[p] ?? p;
  const badge = (s: SubscriptionRequest["status"]) => (
    <span className={`inline-flex items-center rounded-full px-2.5 h-6 text-xs font-semibold whitespace-nowrap ${TONE[s]}`}>
      {t.status[s] ?? s}
    </span>
  );

  return (
    <div className="grid gap-8">
      <header>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-muted mt-1 max-w-3xl">{t.sub}</p>
      </header>

      {(done === "confirmed" || done === "rejected") && (
        <p role="status" className="rounded-[16px] bg-[#e3f4ec] text-[#14653f] dark:bg-[#143a2b] dark:text-[#8ee6b9] px-4 py-3 font-medium">
          {done === "confirmed" ? t.result.confirmed : t.result.rejected}
        </p>
      )}

      <section aria-labelledby="pending-title" className="grid gap-4">
        <h2 id="pending-title" className="text-xl font-bold">
          {t.pendingTitle}
        </h2>
        {pending.length === 0 ? (
          <Empty>{t.pendingEmpty}</Empty>
        ) : (
          <ul className="grid gap-4">
            {pending.map((r) => {
              const months = plural(r.months, c.months, locale);
              const src = `/admin/receipt/${r.id}`;
              return (
                <li key={r.id} className="panel p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
                  {r.receipt_image_id ? (
                    <a
                      href={src}
                      target="_blank"
                      rel="noopener"
                      className="block shrink-0 w-full sm:w-28 h-40 sm:h-36 rounded-[14px] overflow-hidden ring-1 ring-line bg-surface focus-visible:ring-2 focus-visible:ring-bayo"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={t.receipt} loading="lazy" className="w-full h-full object-cover" />
                      <span className="sr-only">
                        {f(t.openReceipt, { store: r.store })} {m.admin.newTab}
                      </span>
                    </a>
                  ) : (
                    <p className="shrink-0 sm:w-28 text-sm text-muted">{t.noReceipt}</p>
                  )}
                  <div className="min-w-0 flex-1 grid gap-3 content-start">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <Link href={`/admin/stores/${r.store_id}`} className="inline-flex items-center min-h-11 font-semibold underline underline-offset-4">
                        {r.store}
                      </Link>
                      <span className="text-lg font-bold whitespace-nowrap">{money(r.amount, locale)}</span>
                    </div>
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-sm">
                      <div>
                        <dt className="text-xs text-muted">{t.cols.plan}</dt>
                        <dd>
                          {planName(r.plan)} · {months}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">{t.cols.method}</dt>
                        <dd>{m.admin.methods[r.method] ?? r.method}</dd>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <dt className="text-xs text-muted">{t.cols.date}</dt>
                        <dd>{fmt.format(new Date(r.created_at))}</dd>
                      </div>
                    </dl>
                    <RequestActions id={r.id} store={r.store} months={months} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="recent-title" className="grid gap-4">
        <h2 id="recent-title" className="text-xl font-bold">
          {t.recentTitle}
        </h2>
        {recent.length === 0 ? (
          <Empty>{t.recentEmpty}</Empty>
        ) : (
          <>
            {/* Phones: one card per request. */}
            <ul className="md:hidden grid gap-3" aria-label={t.recentTitle}>
              {recent.map((r) => (
                <li key={r.id} className="panel p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <Link href={`/admin/stores/${r.store_id}`} className="inline-flex items-center min-h-11 font-semibold underline underline-offset-4">
                      {r.store}
                    </Link>
                    {badge(r.status)}
                  </div>
                  <p>
                    {planName(r.plan)} · {plural(r.months, c.months, locale)} · <span className="font-semibold">{money(r.amount, locale)}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {m.admin.methods[r.method] ?? r.method} · {fmt.format(new Date(r.created_at))}
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden md:block panel overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{t.recentTitle}</caption>
                <thead className="text-muted">
                  <tr className="border-b border-line">
                    <th scope="col" className="text-start font-medium p-4">{t.cols.store}</th>
                    <th scope="col" className="text-end font-medium p-4">{t.cols.amount}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.plan}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.method}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.status}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.date}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {recent.map((r) => (
                    <tr key={r.id}>
                      <th scope="row" className="p-4 text-start font-normal">
                        <Link href={`/admin/stores/${r.store_id}`} className="hover:underline underline-offset-4">
                          {r.store}
                        </Link>
                      </th>
                      <td className="p-4 text-end whitespace-nowrap font-medium">{money(r.amount, locale)}</td>
                      <td className="p-4 whitespace-nowrap">
                        {planName(r.plan)} · {plural(r.months, c.months, locale)}
                      </td>
                      <td className="p-4 whitespace-nowrap">{m.admin.methods[r.method] ?? r.method}</td>
                      <td className="p-4 whitespace-nowrap">{badge(r.status)}</td>
                      <td className="p-4 whitespace-nowrap text-muted">{fmt.format(new Date(r.created_at))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
