"use client";

import { useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/config";
import { count as plural, f, money, num, type CountForms } from "@/i18n/format";

export type TrendDay = {
  /** YYYY-MM-DD (Baghdad day) */
  key: string;
  /** Short date under the axis; empty when this day gets no axis label. */
  axis: string;
  /** Full date for the tooltip and the table. */
  date: string;
  orders: number;
  revenue: number;
  visits: number;
};

const MEASURES = ["orders", "sales", "visits"] as const;
type Measure = (typeof MEASURES)[number];

/** Round ticks: 0 and 2–4 steps of 1/2/5 × 10^k. */
function ticks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 3;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((x) => x * p).find((s) => s >= raw) ?? p * 10);
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = 0; v <= top; v += step) out.push(v);
  return out;
}

/**
 * Daily columns for one measure at a time (orders, sales or visits; a toggle, never two axes).
 * Thin bars (≤24px, 4px rounded top, square at the baseline), hairline grid, hover/tap/keyboard tooltip,
 * a one-line summary and a table view so nothing is hover-only.
 * Time runs left → right in every language (dir="ltr" on the plot); text around it follows the page.
 */
export function TrendChart({ days }: { days: TrendDay[] }) {
  const { m, locale, dir } = useI18n();
  const a = m.dashboard.analytics;
  const t = m.dashboard.home.chart;
  const [measure, setMeasure] = useState<Measure>("orders");
  const [active, setActive] = useState<number | null>(null);
  const id = useId();

  const pick = (d: TrendDay) => (measure === "orders" ? d.orders : measure === "sales" ? d.revenue : d.visits);
  const x = m.dashboard.homeExtra;
  const count = (forms: CountForms, n: number) => plural(n, forms, locale);
  const text = (v: number) => (measure === "sales" ? money(v, locale) : count(measure === "orders" ? x.orders : x.visits, v));
  // Sales here are product sales (delivery fees are not part of the daily figure).
  const name: Record<Measure, string> = { orders: a.tiles.orders, sales: x.salesProducts, visits: a.tiles.visits };
  const title = measure === "orders" ? a.charts.orders : measure === "sales" ? t.sales : a.charts.visits;

  const values = days.map(pick);
  const total = values.reduce((s, v) => s + v, 0);
  const max = Math.max(0, ...values);
  // Latest day wins a tie: "best day" should feel current.
  const best = values.lastIndexOf(max);
  const scale = ticks(max);
  const top = scale.at(-1)!;
  // Axis numbers in full under 10,000, compact on an axis that reaches it (one style per axis).
  const compact = new Intl.NumberFormat(INTL_LOCALE[locale], { notation: "compact", maximumFractionDigits: 1 });
  const tick = (v: number) => (top >= 10_000 ? compact.format(v) : num(v, locale));
  const n = days.length;

  const visitsTotal = days.reduce((s, d) => s + d.visits, 0);
  const emptyHint = measure === "visits" || visitsTotal === 0 ? a.empty.noVisits : a.empty.noOrders;

  // The plot is always left → right, so arrows match what the eye sees.
  const move = (e: React.KeyboardEvent) => {
    const cur = active ?? n - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = Math.min(n - 1, cur + 1);
    else if (e.key === "ArrowLeft") next = Math.max(0, cur - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape") next = null;
    else return;
    e.preventDefault();
    setActive(next);
  };
  const now = active != null ? days[active] : null;

  return (
    <figure className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <figcaption className="font-semibold">{title}</figcaption>
          {total > 0 && (
            <p className="mt-0.5 text-sm text-muted">
              {f(t.total, { value: text(total) })}
              <span aria-hidden className="mx-1.5">·</span>
              {f(t.best, { day: days[best].date })}
            </p>
          )}
        </div>
        {/* One measure at a time: a segmented switch, not two series on one plot. */}
        <div role="group" aria-label={t.measureLabel} className="inline-flex shrink-0 rounded-full bg-chip p-1 max-sm:w-full">
          {MEASURES.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={measure === k}
              onClick={() => {
                setMeasure(k);
                setActive(null);
              }}
              className={`h-10 px-3.5 rounded-full text-sm font-medium whitespace-nowrap max-sm:flex-1 transition-colors duration-(--dur-fast) motion-reduce:transition-none focus-visible:outline-offset-0 ${
                measure === k ? "bg-surface text-ink shadow-soft" : "text-muted hover:text-ink"
              }`}
            >
              {name[k]}
            </button>
          ))}
        </div>
      </div>

      {total === 0 ? (
        <p className="mt-4 rounded-[20px] bg-paper/70 px-4 py-5 text-sm text-muted leading-relaxed">{emptyHint}</p>
      ) : (
        <>
          <div className="mt-4 flex gap-2" dir="ltr">
            {/* Y ticks on the left, tabular so they line up. */}
            <div className={`relative h-40 md:h-48 shrink-0 text-xs text-muted tabular-nums ${top >= 10_000 ? "w-14" : "w-8"}`} aria-hidden>
              {scale.map((v) => (
                <span key={v} className="absolute right-0 translate-y-1/2 leading-none whitespace-nowrap" style={{ bottom: `${(v / top) * 100}%` }}>
                  {tick(v)}
                </span>
              ))}
            </div>
            <div className="flex-1 min-w-0">
              <div
                role="group"
                aria-label={title}
                aria-describedby={`${id}-live`}
                tabIndex={0}
                onKeyDown={move}
                onFocus={() => setActive((x) => x ?? n - 1)}
                onBlur={() => setActive(null)}
                onPointerLeave={() => setActive(null)}
                className="relative h-40 md:h-48 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-bayo focus-visible:ring-offset-4 focus-visible:ring-offset-surface"
              >
                {scale.map((v) => (
                  <div key={v} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(v / top) * 100}%` }} />
                ))}
                <ol className="absolute inset-0 flex items-stretch">
                  {days.map((d, i) => {
                    const v = values[i];
                    const h = top > 0 ? (v / top) * 100 : 0;
                    const on = active === i;
                    const pos = i < n * 0.25 ? "left-0" : i >= n * 0.75 ? "right-0" : "left-1/2 -translate-x-1/2";
                    return (
                      <li
                        key={d.key}
                        className={`relative flex-1 min-w-0 flex items-end justify-center px-px rounded-t-[4px] ${on ? "bg-chip/70" : ""}`}
                        onPointerEnter={() => setActive(i)}
                        onPointerDown={() => setActive(i)}
                      >
                        {v > 0 && (
                          <span
                            aria-hidden
                            className={`block w-full max-w-6 rounded-t-[4px] bg-bayo transition-opacity duration-(--dur-fast) motion-reduce:transition-none ${
                              active != null && !on ? "opacity-55" : ""
                            }`}
                            style={{ height: `max(${h}%, 3px)` }}
                          />
                        )}
                        {on && (
                          <span
                            aria-hidden
                            dir={dir}
                            className={`pointer-events-none absolute -top-2 z-10 ${pos} whitespace-nowrap rounded-[12px] bg-surface px-3 py-2 text-start shadow-float ring-1 ring-line`}
                          >
                            <span className="block font-semibold leading-tight">{text(v)}</span>
                            <span className="block text-xs text-muted leading-tight">{d.date}</span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
              {/* X labels: a few dates only, never one per bar on 30 days. */}
              <div className="mt-1.5 flex text-xs text-muted" aria-hidden>
                {days.map((d, i) => (
                  <span key={d.key} className="relative flex-1 min-w-0 h-4">
                    {d.axis && (
                      <span
                        className={`absolute whitespace-nowrap tabular-nums ${
                          n > 7 && i === 0 ? "left-0" : n > 7 && i === n - 1 ? "right-0" : "left-1/2 -translate-x-1/2"
                        }`}
                      >
                        {d.axis}
                      </span>
                    )}
                  </span>
                ))}
              </div>
              <p id={`${id}-live`} className="sr-only" aria-live="polite">
                {now ? `${now.date}: ${text(pick(now))}` : ""}
              </p>
            </div>
          </div>

          <details className="mt-3 text-sm">
            <summary className="inline-flex min-h-11 items-center cursor-pointer text-bayo font-medium hover:underline underline-offset-4">
              {a.charts.table}
            </summary>
            <div className="mt-1 max-h-72 overflow-auto rounded-[12px] ring-1 ring-line">
              <table className="w-full">
                <caption className="sr-only">{title}</caption>
                <thead className="sticky top-0 bg-chip text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-start font-medium">{a.charts.day}</th>
                    <th scope="col" className="px-3 py-2 text-end font-medium">{name[measure]}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...days].reverse().map((d) => (
                    <tr key={d.key}>
                      <td className="px-3 py-1.5">{d.date}</td>
                      <td className="px-3 py-1.5 text-end tabular-nums">{measure === "sales" ? money(pick(d), locale) : num(pick(d), locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </figure>
  );
}
