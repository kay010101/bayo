"use client";

import { useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/config";
import { money, num } from "@/i18n/format";

export type DayPoint = {
  /** YYYY-MM-DD */
  key: string;
  /** Short date under the axis; empty when this day gets no axis label. */
  axis: string;
  /** Full date for the tooltip and the table. */
  date: string;
  value: number;
};

/** Round ticks over [min, max] (min ≤ 0 ≤ max): 0 always on the scale, 2–4 steps of 1/2/5 × 10^k. */
function ticks(min: number, max: number): number[] {
  const span = max - min;
  if (span <= 0) return [0, 1];
  const raw = span / 3;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((x) => x * p).find((s) => s >= raw) ?? p * 10);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v));
  return out;
}

/**
 * Daily columns for one measure (single series, so no legend: the title names it). Values may go below zero
 * (a day sold at a loss): those columns hang from the zero line in the "bad" tone.
 * Thin bars (≤24px, 4px rounded data end, square at the baseline), hairline grid, hover/tap/keyboard tooltip,
 * and a table view under it so no value is hover-only. Time runs left → right in every language.
 */
export function DayBars({
  title,
  data,
  unit = "count",
  tableLabel,
  dayHead,
  valueHead,
}: {
  title: string;
  data: DayPoint[];
  unit?: "count" | "money";
  tableLabel: string;
  dayHead: string;
  valueHead: string;
}) {
  const { locale } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const values = data.map((d) => d.value);
  const scale = ticks(Math.min(0, ...values), Math.max(0, ...values));
  const lo = scale[0];
  const hi = scale.at(-1)!;
  const span = hi - lo || 1;
  const pos = (v: number) => ((v - lo) / span) * 100; // % from the bottom
  const zero = pos(0);
  const n = data.length;
  const compact = new Intl.NumberFormat(INTL_LOCALE[locale], { notation: "compact", maximumFractionDigits: 1 });
  const big = Math.max(Math.abs(lo), Math.abs(hi)) >= 10_000;
  const tick = (v: number) => (big ? compact.format(v) : num(v, locale));
  const full = (v: number) => (unit === "money" ? money(v, locale) : num(v, locale));

  // The plot is dir="ltr" (time left → right), so arrows map directly.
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

  const now = active != null ? data[active] : null;
  const plotH = "h-40 md:h-48";

  return (
    <figure className="min-w-0">
      <figcaption className="font-semibold">{title}</figcaption>
      <div className="mt-3 flex gap-2" dir="ltr">
        {/* Y ticks, tabular so they line up. */}
        <div className={`relative ${plotH} shrink-0 w-10 text-xs text-muted tabular-nums`} aria-hidden>
          {scale.map((v) => (
            <span key={v} className="absolute end-0 translate-y-1/2 leading-none" style={{ bottom: `${pos(v)}%` }}>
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
            onFocus={() => setActive((a) => a ?? n - 1)}
            onBlur={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
            className={`relative ${plotH} rounded-md outline-none focus-visible:ring-2 focus-visible:ring-bayo focus-visible:ring-offset-4 focus-visible:ring-offset-surface`}
          >
            {/* Hairline grid, recessive; the zero line a step stronger when the scale goes negative. */}
            {scale.map((v) => (
              <div
                key={v}
                aria-hidden
                className={`absolute inset-x-0 border-t ${v === 0 && lo < 0 ? "border-muted/50" : "border-line"}`}
                style={{ bottom: `${pos(v)}%` }}
              />
            ))}
            <ol className="absolute inset-0 flex items-stretch">
              {data.map((d, i) => {
                const on = active === i;
                const h = (Math.abs(d.value) / span) * 100;
                const neg = d.value < 0;
                const tipPos = i < n * 0.2 ? "left-0" : i >= n * 0.8 ? "right-0" : "left-1/2 -translate-x-1/2";
                return (
                  <li
                    key={d.key}
                    className={`relative flex-1 min-w-0 px-px ${on ? "bg-chip/70" : ""}`}
                    onPointerEnter={() => setActive(i)}
                    onPointerDown={() => setActive(i)}
                  >
                    {d.value !== 0 && (
                      <span
                        aria-hidden
                        className={`absolute left-1/2 -translate-x-1/2 block w-[calc(100%-2px)] max-w-6 ${
                          neg ? "rounded-b-[4px] bg-bad" : "rounded-t-[4px] bg-bayo"
                        } transition-opacity duration-(--dur-fast) motion-reduce:transition-none ${active != null && !on ? "opacity-60" : ""}`}
                        style={
                          neg
                            ? { top: `${100 - zero}%`, height: `max(${h}%, 3px)` }
                            : { bottom: `${zero}%`, height: `max(${h}%, 3px)` }
                        }
                      />
                    )}
                    {on && (
                      <span
                        aria-hidden
                        className={`pointer-events-none absolute top-0 z-10 ${tipPos} whitespace-nowrap rounded-[12px] bg-surface px-3 py-2 text-start shadow-float ring-1 ring-line`}
                      >
                        <span className={`block font-semibold leading-tight tabular-nums ${neg ? "text-bad" : ""}`}>{full(d.value)}</span>
                        <span className="block text-xs text-muted leading-tight">{d.date}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          {/* X labels: a few dates only, never one per bar on 30+ days. */}
          <div className="mt-1.5 flex text-xs text-muted" aria-hidden>
            {data.map((d, i) => (
              <span key={d.key} className="relative flex-1 min-w-0 h-4">
                {d.axis && (
                  <span className={`absolute whitespace-nowrap tabular-nums ${n > 7 && i === 0 ? "left-0" : n > 7 && i === n - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>
                    {d.axis}
                  </span>
                )}
              </span>
            ))}
          </div>
          <p id={`${id}-live`} className="sr-only" aria-live="polite">
            {now ? `${now.date}: ${full(now.value)}` : ""}
          </p>
        </div>
      </div>

      <details className="mt-3 text-sm">
        <summary className="inline-flex min-h-11 items-center cursor-pointer text-bayo font-medium hover:underline underline-offset-4">{tableLabel}</summary>
        <div className="mt-1 max-h-72 overflow-auto rounded-[12px] ring-1 ring-line">
          <table className="w-full text-start">
            <thead className="sticky top-0 bg-chip text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-start font-medium">{dayHead}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{valueHead}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...data].reverse().map((d) => (
                <tr key={d.key}>
                  <td className="px-3 py-1.5">{d.date}</td>
                  <td className={`px-3 py-1.5 text-end tabular-nums ${d.value < 0 ? "text-bad" : ""}`}>{full(d.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
