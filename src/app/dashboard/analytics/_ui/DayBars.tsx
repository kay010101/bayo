"use client";

import { useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { num } from "@/i18n/format";

export type DayPoint = {
  /** YYYY-MM-DD */
  key: string;
  /** Short date under the axis; empty when this day gets no axis label. */
  axis: string;
  /** Full date for the tooltip and the table. */
  date: string;
  value: number;
  /** The value with its unit, e.g. "3 طلب" / "3 orders". */
  text: string;
};

/** Round y-axis ticks for whole counts: 0 and 2–4 steps of 1/2/5 × 10^k. */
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
 * Daily columns for one measure (single series, so no legend: the title names it).
 * Thin bars (≤24px, 4px rounded top, square at the baseline), hairline grid, hover/focus tooltip per day,
 * arrow keys move between days, and a table view under it so no value is hover-only.
 * Days run from the start edge (oldest) to the end edge (today) in both RTL and LTR.
 */
export function DayBars({
  title,
  data,
  size = "lg",
  tableLabel,
  dayHead,
  valueHead,
}: {
  title: string;
  data: DayPoint[];
  size?: "lg" | "sm";
  tableLabel: string;
  dayHead: string;
  valueHead: string;
}) {
  const { locale, dir } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const max = Math.max(0, ...data.map((d) => d.value));
  const scale = size === "sm" ? [0, ticks(max).at(-1)!] : ticks(max);
  const top = scale.at(-1)!;
  const n = data.length;
  const plotH = size === "sm" ? "h-20" : "h-36 md:h-44";
  const label = (v: number) => num(v, locale);

  const move = (e: React.KeyboardEvent) => {
    const rtl = dir === "rtl";
    const fwd = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    const cur = active ?? n - 1;
    let next: number | null = null;
    if (e.key === fwd) next = Math.min(n - 1, cur + 1);
    else if (e.key === back) next = Math.max(0, cur - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape") next = null;
    else return;
    e.preventDefault();
    setActive(next);
  };

  const now = active != null ? data[active] : null;

  return (
    <figure className="min-w-0">
      <figcaption className="font-semibold">{title}</figcaption>
      <div className="mt-3 flex gap-2">
        {/* Y ticks sit at the start edge, in text ink, tabular so they line up. */}
        <div className={`relative ${plotH} shrink-0 w-8 text-xs text-muted tabular-nums`} aria-hidden>
          {scale.map((v) => (
            <span key={v} className="absolute end-0 translate-y-1/2 leading-none" style={{ bottom: `${(v / top) * 100}%` }}>
              {label(v)}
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
            {/* Hairline grid, recessive. */}
            {scale.map((v) => (
              <div key={v} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(v / top) * 100}%` }} />
            ))}
            <ol className="absolute inset-0 flex items-stretch">
              {data.map((d, i) => {
                const h = top > 0 ? (d.value / top) * 100 : 0;
                const on = active === i;
                // Keep the tooltip inside the plot near the edges.
                const pos = i < n * 0.2 ? "start-0" : i >= n * 0.8 ? "end-0" : "left-1/2 -translate-x-1/2";
                return (
                  <li
                    key={d.key}
                    className={`relative flex-1 min-w-0 flex items-end justify-center px-px ${on ? "bg-chip/70" : ""}`}
                    onPointerEnter={() => setActive(i)}
                    onPointerDown={() => setActive(i)}
                  >
                    {d.value > 0 && (
                      <span
                        aria-hidden
                        className={`block w-full max-w-6 rounded-t-[4px] bg-bayo transition-opacity duration-(--dur-fast) motion-reduce:transition-none ${active != null && !on ? "opacity-60" : ""}`}
                        style={{ height: `max(${h}%, 3px)` }}
                      />
                    )}
                    {on && (
                      <span
                        aria-hidden
                        className={`pointer-events-none absolute top-0 z-10 ${pos} whitespace-nowrap rounded-[12px] bg-surface px-3 py-2 text-start shadow-float ring-1 ring-line`}
                      >
                        <span className="block font-semibold leading-tight tabular-nums">{d.text}</span>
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
            {data.map((d, i) => (
              <span key={d.key} className="relative flex-1 min-w-0 h-4">
                {d.axis && (
                  <span className={`absolute whitespace-nowrap tabular-nums ${n > 7 && i === 0 ? "start-0" : n > 7 && i === n - 1 ? "end-0" : "left-1/2 -translate-x-1/2"}`}>
                    {d.axis}
                  </span>
                )}
              </span>
            ))}
          </div>
          <p id={`${id}-live`} className="sr-only" aria-live="polite">
            {now ? `${now.date}: ${now.text}` : ""}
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
                  <td className="px-3 py-1.5 text-end tabular-nums">{label(d.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
