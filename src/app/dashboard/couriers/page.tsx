import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { regenerateCourierLink, setCourierActive } from "./actions";
import { AddCourierForm } from "./CourierParts";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.merchant.couriers.title };
}

type Courier = { id: string; name: string; phone: string; token: string; active: boolean };
type DayRow = { courier_id: string; delivered: number; collected: number };
type OpenRow = { courier_id: string; open: number; to_collect: number };
type SP = { day?: string | string[] };

/** Today in Baghdad and the oldest day the summary goes back to (a year), both as YYYY-MM-DD. */
function dayWindow() {
  const now = new Date();
  const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" }).format(d);
  return { today: ymd(now), minDay: ymd(new Date(now.getTime() - 365 * 86_400_000)) };
}
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default async function Couriers({ searchParams }: { searchParams: Promise<SP> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.merchant.couriers;
  const { today, minDay } = dayWindow();
  const rawDay = (await searchParams).day;
  const wanted = Array.isArray(rawDay) ? rawDay[0] : rawDay;
  // Only real calendar dates (2026-02-31 is refused), never in the future, at most a year back.
  const real = (d: string) => {
    const at = new Date(`${d}T00:00:00Z`);
    return DAY.test(d) && !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === d;
  };
  const day = wanted && real(wanted) && wanted <= today && wanted >= minDay ? wanted : today;
  const isToday = day === today;
  const appUrl = (process.env.APP_URL ?? "").replace(/\/+$/, "");

  const [couriers, dayRows, openRows] = await Promise.all([
    sql<Courier[]>`
      select id, name, phone, token, active from couriers where store_id = ${store.id}
      order by active desc, created_at, id`,
    // Delivered on that Baghdad day = the order's last "delivered" event falls inside it.
    sql<DayRow[]>`
      select o.courier_id, count(*)::int as delivered,
             coalesce(sum(o.total) filter (where o.cash_collected), 0)::int as collected
      from orders o
      join lateral (select max(e.created_at) as at from order_events e where e.order_id = o.id and e.status = 'delivered') d on true
      where o.store_id = ${store.id} and o.courier_id is not null and o.status = 'delivered'
        and d.at >= (${day}::date::timestamp at time zone 'Asia/Baghdad')
        and d.at < ((${day}::date + 1)::timestamp at time zone 'Asia/Baghdad')
      group by o.courier_id`,
    sql<OpenRow[]>`
      select courier_id, count(*)::int as open,
             coalesce(sum(total) filter (where payment_status <> 'paid'), 0)::int as to_collect
      from orders
      where store_id = ${store.id} and courier_id is not null and status in ('new', 'confirmed', 'shipped')
      group by courier_id`,
  ]);
  const byDay = new Map(dayRows.map((r) => [r.courier_id, r]));
  const byOpen = new Map(openRows.map((r) => [r.courier_id, r]));
  // Stopped couriers only appear in the summary when they have something to show.
  const summary = couriers.filter((c) => c.active || byDay.has(c.id) || byOpen.has(c.id));
  const totals = summary.reduce(
    (a, c) => ({
      delivered: a.delivered + (byDay.get(c.id)?.delivered ?? 0),
      collected: a.collected + (byDay.get(c.id)?.collected ?? 0),
      open: a.open + (byOpen.get(c.id)?.open ?? 0),
      toCollect: a.toCollect + (byOpen.get(c.id)?.to_collect ?? 0),
    }),
    { delivered: 0, collected: 0, open: 0, toCollect: 0 },
  );
  const dayLabel = dateFmt(locale, { dateStyle: "full" }).format(new Date(`${day}T12:00:00+03:00`));

  return (
    <div className="grid gap-6">
      <div>
        <Link href="/dashboard/orders" className="inline-flex min-h-11 items-center gap-1 text-sm text-bayo">
          {/* Points "back" in both directions: flipped for RTL. */}
          <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          {t.back}
        </Link>
        <h1 className="mt-2 text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 text-muted max-w-prose">{t.sub}</p>
      </div>

      {/* Daily cash: what each courier delivered and collected on one day. */}
      {summary.length > 0 && (
        <section aria-labelledby="couriers-day" className="panel p-5 md:p-7 grid gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="couriers-day" className="text-xl font-semibold">{t.summary.title}</h2>
              <p className="text-sm text-muted">{isToday ? `${t.summary.today} · ${dayLabel}` : dayLabel}</p>
            </div>
            <form action="/dashboard/couriers" className="flex items-end gap-2 max-sm:w-full">
              <label className="field flex-1 min-w-0">
                <span className="text-sm">{t.summary.pick}</span>
                <input type="date" name="day" defaultValue={day} max={today} min={minDay} className="input min-h-11" dir="ltr" />
              </label>
              <button className="btn btn-sm btn-quiet min-h-11 shrink-0">{t.summary.show}</button>
            </form>
          </div>

          <div className="overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0">
            <table className="w-full text-sm min-w-[30rem]">
              <thead>
                <tr className="text-muted text-start border-b border-line">
                  <th scope="col" className="py-2 pe-3 text-start font-medium">{t.summary.courier}</th>
                  <th scope="col" className="py-2 px-3 text-start font-medium">{t.summary.delivered}</th>
                  <th scope="col" className="py-2 px-3 text-start font-medium">{t.summary.collected}</th>
                  {isToday && <th scope="col" className="py-2 ps-3 text-start font-medium">{t.summary.left}</th>}
                </tr>
              </thead>
              <tbody>
                {summary.map((c) => {
                  const d = byDay.get(c.id);
                  const o = byOpen.get(c.id);
                  return (
                    <tr key={c.id} className="border-b border-line last:border-0">
                      <th scope="row" className="py-3 pe-3 text-start font-semibold">{c.name}</th>
                      <td className="py-3 px-3">{num(d?.delivered ?? 0, locale)}</td>
                      <td className="py-3 px-3 font-semibold">{money(d?.collected ?? 0, locale)}</td>
                      {isToday && (
                        <td className="py-3 ps-3">
                          {o ? f(t.summary.leftValue, { n: num(o.open, locale), amount: money(o.to_collect, locale) }) : "—"}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              {summary.length > 1 && (
                <tfoot>
                  <tr className="border-t-2 border-line">
                    <th scope="row" className="py-3 pe-3 text-start">{t.summary.total}</th>
                    <td className="py-3 px-3 font-semibold">{num(totals.delivered, locale)}</td>
                    <td className="py-3 px-3"><span className="tag text-sm">{money(totals.collected, locale)}</span></td>
                    {isToday && (
                      <td className="py-3 ps-3 font-semibold">
                        {f(t.summary.leftValue, { n: num(totals.open, locale), amount: money(totals.toCollect, locale) })}
                      </td>
                    )}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}

      <section aria-labelledby="couriers-list" className="panel p-5 md:p-7">
        <h2 id="couriers-list" className="text-xl font-semibold">{t.listTitle}</h2>
        {couriers.length === 0 ? (
          <p className="mt-3 text-muted">{t.empty}</p>
        ) : (
          <ul className="mt-5 grid gap-3">
            {couriers.map((c) => {
              const url = `${appUrl}/c/${c.token}`;
              const wa = `https://wa.me/${c.phone}?text=${encodeURIComponent(f(t.shareMessage, { name: c.name, store: store.name, url }))}`;
              return (
                <li key={c.id} className={`rounded-[18px] ring-1 ring-line bg-surface p-3 md:p-4 grid gap-3 ${c.active ? "" : "opacity-75"}`}>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span aria-hidden className="w-11 h-11 shrink-0 rounded-full grid place-items-center font-bold bg-chip text-ink">
                      {c.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{c.name}</p>
                      {c.phone && (
                        <p className="text-sm text-muted">
                          <span dir="ltr">{displayPhone(c.phone)}</span>
                        </p>
                      )}
                    </div>
                    {!c.active && <span className="chip text-sm">{t.inactive}</span>}
                  </div>

                  {c.active ? (
                    <>
                      <div className="grid gap-1">
                        <span className="text-sm text-muted">{t.linkLabel}</span>
                        <code dir="ltr" className="input flex items-center min-h-11 text-sm truncate">{url}</code>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {c.phone && (
                          <a href={wa} target="_blank" rel="noopener" className="btn btn-sm bg-[#16794a] text-white hover:bg-[#11643c] max-sm:w-full max-sm:min-h-11">
                            {t.share}
                          </a>
                        )}
                        <CopyButton text={url} label={t.copy} done={t.copied} className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11" />
                        <a href={`/c/${c.token}`} target="_blank" rel="noopener" className="btn btn-sm btn-ghost max-sm:w-full max-sm:min-h-11">
                          {t.open}
                        </a>
                      </div>
                      <details className="group">
                        <summary className="inline-flex min-h-11 items-center cursor-pointer text-sm text-muted font-medium list-none [&::-webkit-details-marker]:hidden hover:text-ink">
                          {t.more}
                        </summary>
                        <div className="mt-2 grid sm:grid-cols-2 gap-3">
                          <form action={regenerateCourierLink} className="grid gap-2 rounded-[16px] bg-paper/70 ring-1 ring-line p-3">
                            <input type="hidden" name="id" value={c.id} />
                            <p className="text-sm">{t.regenerateNote}</p>
                            <button className="btn btn-sm btn-quiet justify-self-start max-sm:w-full max-sm:min-h-11">{t.regenerate}</button>
                          </form>
                          <form action={setCourierActive} className="grid gap-2 rounded-[16px] bg-bad/5 ring-1 ring-bad/25 p-3">
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="active" value="0" />
                            <p className="text-sm">{t.deactivateNote}</p>
                            <button className="btn btn-sm btn-quiet text-bad justify-self-start max-sm:w-full max-sm:min-h-11">{t.deactivate}</button>
                          </form>
                        </div>
                      </details>
                    </>
                  ) : (
                    <form action={setCourierActive}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="active" value="1" />
                      <button className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11">{t.activate}</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AddCourierForm />
    </div>
  );
}
