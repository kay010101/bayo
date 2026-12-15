import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/admin";
import { sql } from "@/lib/db";
import type { SubscriptionRequest } from "@/app/dashboard/billing/platform";
import { iconProps, rowLink, tableCls, tableWrap, tdCls, thCls, trCls, type Tone } from "../../tones";
import { Badge, Empty, Notice, PageHeader, plural, SectionHead } from "../../ui";
import { RequestActions } from "./RequestActions";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.requests.title };
}

type Row = SubscriptionRequest & { store: string; slug: string };

const TONE: Record<SubscriptionRequest["status"], Tone> = {
  pending: "warn",
  paid: "good",
  failed: "bad",
  rejected: "bad",
  cancelled: "neutral",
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
  const badge = (s: SubscriptionRequest["status"]) => <Badge tone={TONE[s] ?? "neutral"}>{t.status[s] ?? s}</Badge>;

  return (
    <div className="grid gap-10">
      <PageHeader title={t.title} sub={t.sub} />

      {(done === "confirmed" || done === "rejected") && <Notice>{done === "confirmed" ? t.result.confirmed : t.result.rejected}</Notice>}

      <section aria-labelledby="pending-title" className="grid gap-4">
        <SectionHead id="pending-title" title={t.pendingTitle}>
          {pending.length > 0 && <Badge tone="warn"><span className="tabular-nums">{num(pending.length, locale)}</span></Badge>}
        </SectionHead>
        {pending.length === 0 ? (
          <Empty icon="check">{t.pendingEmpty}</Empty>
        ) : (
          <ul className="grid gap-4">
            {pending.map((r) => {
              const months = plural(r.months, c.months, locale);
              const src = `/admin/receipt/${r.id}`;
              return (
                // Review layout: the receipt on the start side, what it should match beside it, the decision below.
                <li key={r.id} className="panel p-4 sm:p-5 grid sm:grid-cols-[11rem_minmax(0,1fr)] gap-4 sm:gap-6">
                  {r.receipt_image_id ? (
                    <a
                      href={src}
                      target="_blank"
                      rel="noopener"
                      className="group relative block w-full h-48 sm:h-auto sm:min-h-52 rounded-[20px] overflow-hidden ring-1 ring-line bg-chip focus-visible:-outline-offset-2"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={t.receipt} loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-(--dur-slow) ease-(--ease-soft) group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
                      <span className="absolute bottom-2 end-2 grid place-items-center w-9 h-9 rounded-full bg-ink/80 text-paper dark:bg-paper/80 dark:text-ink" aria-hidden>
                        <svg {...iconProps} className="w-[18px] h-[18px]">
                          <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
                        </svg>
                      </span>
                      <span className="sr-only">
                        {f(t.openReceipt, { store: r.store })} {m.admin.newTab}
                      </span>
                    </a>
                  ) : (
                    <p className="grid place-items-center min-h-24 sm:min-h-52 rounded-[20px] border border-dashed border-line text-sm text-muted">{t.noReceipt}</p>
                  )}
                  <div className="min-w-0 grid gap-4 content-start">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <div className="min-w-0">
                        <Link href={`/admin/stores/${r.store_id}`} className={`inline-flex items-center min-h-11 max-w-full text-lg ${rowLink}`}>
                          <span className="truncate">{r.store}</span>
                        </Link>
                        <p className="-mt-1.5 text-xs text-muted truncate"><bdi dir="ltr">/s/{r.slug}</bdi></p>
                      </div>
                      <span className="tag tag-flat text-lg mt-2 tabular-nums">{money(r.amount, locale)}</span>
                    </div>
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted">{t.cols.plan}</dt>
                        <dd className="font-medium">
                          {planName(r.plan)} · {months}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">{t.cols.method}</dt>
                        <dd className="font-medium">{m.admin.methods[r.method] ?? r.method}</dd>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <dt className="text-xs text-muted">{t.cols.date}</dt>
                        <dd className="font-medium tabular-nums">{fmt.format(new Date(r.created_at))}</dd>
                      </div>
                    </dl>
                    <div className="border-t border-line pt-4">
                      <RequestActions id={r.id} store={r.store} months={months} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="recent-title" className="grid gap-4">
        <SectionHead id="recent-title" title={t.recentTitle} />
        {recent.length === 0 ? (
          <Empty>{t.recentEmpty}</Empty>
        ) : (
          <>
            {/* Phones: one card per request. */}
            <ul className="md:hidden grid gap-3" aria-label={t.recentTitle}>
              {recent.map((r) => (
                <li key={r.id} className="panel p-4 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <Link href={`/admin/stores/${r.store_id}`} className={`inline-flex items-center min-h-11 min-w-0 ${rowLink}`}>
                      <span className="truncate">{r.store}</span>
                    </Link>
                    {badge(r.status)}
                  </div>
                  <p className="tabular-nums">
                    {planName(r.plan)} · {plural(r.months, c.months, locale)} · <span className="font-semibold">{money(r.amount, locale)}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted tabular-nums">
                    {m.admin.methods[r.method] ?? r.method} · {fmt.format(new Date(r.created_at))}
                  </p>
                </li>
              ))}
            </ul>
            <div className={tableWrap}>
              <table className={tableCls}>
                <caption className="sr-only">{t.recentTitle}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.store}</th>
                    <th scope="col" className={`${thCls} text-end`}>{t.cols.amount}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.plan}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.method}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.status}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.date}</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((r) => (
                    <tr key={r.id} className={trCls}>
                      <th scope="row" className={`${tdCls} text-start font-normal`}>
                        <Link href={`/admin/stores/${r.store_id}`} className={rowLink}>
                          {r.store}
                        </Link>
                      </th>
                      <td className={`${tdCls} text-end whitespace-nowrap font-semibold tabular-nums`}>{money(r.amount, locale)}</td>
                      <td className={`${tdCls} whitespace-nowrap`}>
                        {planName(r.plan)} · {plural(r.months, c.months, locale)}
                      </td>
                      <td className={`${tdCls} whitespace-nowrap`}>{m.admin.methods[r.method] ?? r.method}</td>
                      <td className={`${tdCls} whitespace-nowrap`}>{badge(r.status)}</td>
                      <td className={`${tdCls} whitespace-nowrap text-muted tabular-nums`}>{fmt.format(new Date(r.created_at))}</td>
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
