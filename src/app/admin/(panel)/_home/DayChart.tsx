"use client";

import { useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { iconProps } from "../../tones";

/**
 * Everything the chart prints is formatted on the server (numbers, money, dates), so the server and browser
 * render the same text whatever Intl data each has. The client only adds hover, keyboard and the measure switch.
 */
export type ChartSeries = {
  key: string;
  label: string;
  /** The period total, formatted ("1,240 طلب", "3,400,000 د.ع"). */
  total: string;
  values: number[];
  /** Each day's value, formatted, for the tooltip and the table. */
  shown: string[];
  /** Top of the scale; the gridlines sit at 0, top/2 and top. 0 = nothing to draw. */
  top: number;
  /** Labels for the three gridlines, bottom to top. */
  ticks: [string, string, string];
  empty: string;
};

type Props = {
  title: string;
  /** Under the title: what the totals cover ("آخر 30 يوم"). */
  caption: string;
  /** Short day label per bar ("15 Dec") and the long one for the tooltip and the table. */
  dayShort: string[];
  dayLong: string[];
  series: ChartSeries[];
  size?: "md" | "sm";
};

export function DayChart({ title, caption, dayShort, dayLong, series, size = "md" }: Props) {
  const { m, dir } = useI18n();
  const t = m.admin.home.chart;
  const uid = useId();
  const [sel, setSel] = useState(0);
  const [hi, setHi] = useState<number | null>(null);
  const [kbd, setKbd] = useState(false);
  const s = series[sel] ?? series[0];
  const n = s.values.length;
  const mid = Math.floor((n - 1) / 2);
  const sm = size === "sm";
  // The widest gridline label sets the gutter, so labels never sit on the bars.
  const longest = s.ticks.reduce((a, b) => (b.length > a.length ? b : a), "");
  const thin = n > 45;

  const move = (to: number) => {
    setKbd(true);
    setHi(Math.max(0, Math.min(n - 1, to)));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const cur = hi ?? n - 1;
    // Time runs left to right in every language, so the arrows follow the picture.
    if (e.key === "ArrowRight") move(cur + 1);
    else if (e.key === "ArrowLeft") move(cur - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(n - 1);
    else if (e.key === "Escape") setHi(null);
    else return;
    e.preventDefault();
  };

  const readout = (i: number) => (
    <>
      <span className="block text-[11px] opacity-75 font-normal">{dayLong[i]}</span>
      {series.map((x, k) => (
        <span key={x.key} className="flex items-center gap-2 leading-tight mt-1">
          {/* Line key, not a box: which measure this row is. */}
          <span className={`w-2.5 h-0.5 rounded-full ${k === sel ? "bg-current" : "bg-current opacity-40"}`} aria-hidden />
          <b className="font-semibold">{x.shown[i]}</b>
          {series.length > 1 && <span className="opacity-75">{x.label}</span>}
        </span>
      ))}
    </>
  );

  return (
    <figure className={`panel ${sm ? "p-5" : "p-5 sm:p-6"} min-w-0`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <figcaption className="min-w-0">
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-muted">{caption}</span>
        </figcaption>
        {series.length > 1 && (
          // A two-way switch: the two measures have different scales, so they take turns on one axis.
          <div role="group" aria-label={t.measure} className="inline-flex shrink-0 rounded-full bg-chip p-1 gap-1">
            {series.map((x, k) => (
              <button
                key={x.key}
                type="button"
                aria-pressed={k === sel}
                onClick={() => setSel(k)}
                className={`rounded-full px-3.5 min-h-9 [@media(pointer:coarse)]:min-h-11 text-sm font-medium cursor-pointer transition-[background-color,color,box-shadow,scale] duration-(--dur-fast) ease-(--ease-soft) active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                  k === sel ? "bg-surface text-ink shadow-soft" : "text-muted hover:text-ink"
                }`}
              >
                {x.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className={`${sm ? "mt-3 text-2xl" : "mt-4 text-3xl"} font-bold display leading-none`}>{s.total}</p>

      <div
        className={`relative ${sm ? "mt-9" : "mt-11"} rounded-[12px] outline-offset-4`}
        tabIndex={0}
        role="group"
        aria-label={`${title}: ${s.label}`}
        aria-describedby={`${uid}-hint`}
        onKeyDown={onKey}
        onFocus={() => {
          setKbd(true);
          setHi((h) => h ?? n - 1);
        }}
        onBlur={() => {
          setKbd(false);
          setHi(null);
        }}
      >
        <span id={`${uid}-hint`} className="sr-only">{t.keys}</span>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2" dir="ltr">
          {/* Gutter: gridline labels, right-aligned against the plot. */}
          <div className={`relative ${sm ? "h-24" : "h-40 sm:h-48"} text-[11px] leading-none text-muted tabular-nums text-right`} aria-hidden>
            <span className="invisible block">{longest}</span>
            {s.top > 0 &&
              s.ticks.map((label, k) => (
                <span key={k} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - k * 50}%` }}>
                  {label}
                </span>
              ))}
            {s.top === 0 && <span className="absolute right-0 bottom-0 translate-y-1/2">{s.ticks[0]}</span>}
          </div>

          <div className={`relative ${sm ? "h-24" : "h-40 sm:h-48"}`} onPointerLeave={() => !kbd && setHi(null)}>
            {/* Hairline grid: solid, recessive; the baseline a step darker. */}
            {s.top > 0 && (
              <>
                <div className="absolute inset-x-0 top-0 border-t border-line/70" aria-hidden />
                <div className="absolute inset-x-0 top-1/2 border-t border-line/70" aria-hidden />
              </>
            )}
            <div className="absolute inset-x-0 bottom-0 border-t border-line" aria-hidden />

            <div className="absolute inset-0 flex items-end" aria-hidden>
              {s.values.map((v, i) => (
                <div
                  key={i}
                  className={`relative flex-1 h-full flex items-end justify-center ${thin ? "px-px" : "px-[1px] sm:px-[2px]"} rounded-[6px] ${
                    hi === i ? "bg-chip/70" : ""
                  }`}
                  onPointerEnter={() => {
                    setKbd(false);
                    setHi(i);
                  }}
                >
                  <div
                    className={`w-full max-w-6 rounded-t-[4px] transition-[background-color] duration-(--dur-fast) motion-reduce:transition-none ${
                      hi === i ? "bg-bayo-deep" : "bg-bayo"
                    }`}
                    // A day with a value never vanishes into the baseline (2px minimum); a zero draws nothing.
                    style={{ height: v > 0 && s.top > 0 ? `max(2px, ${(v / s.top) * 100}%)` : 0 }}
                  />
                </div>
              ))}
            </div>

            {s.top === 0 && (
              <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-muted" dir={dir}>
                {s.empty}
              </p>
            )}

            {hi != null && (
              <div
                className="pointer-events-none absolute bottom-full mb-2 z-20 whitespace-nowrap rounded-[12px] bg-ink text-paper shadow-float text-xs px-3 py-2 tabular-nums"
                dir={dir}
                style={
                  hi / n < 0.2
                    ? { left: `${(hi / n) * 100}%` }
                    : hi / n > 0.8
                      ? { right: `${((n - hi - 1) / n) * 100}%` }
                      : { left: `${((hi + 0.5) / n) * 100}%`, transform: "translateX(-50%)" }
                }
                aria-hidden
              >
                {readout(hi)}
              </div>
            )}
          </div>

          <span aria-hidden />
          <div className="mt-2 grid grid-cols-3 text-[11px] text-muted tabular-nums" aria-hidden>
            <span className="text-left truncate">{dayShort[0]}</span>
            <span className="text-center truncate">{n > 2 ? dayShort[mid] : ""}</span>
            <span className="text-right truncate">{m.admin.chart.today}</span>
          </div>
        </div>
        {/* Keyboard users hear the day they moved to; mouse hovers stay quiet. */}
        <p className="sr-only" aria-live="polite">
          {kbd && hi != null ? `${dayLong[hi]}: ${series.map((x) => `${x.label} ${x.shown[hi]}`).join(dir === "rtl" ? "، " : ", ")}` : ""}
        </p>
      </div>

      <details className="mt-4 pt-1 border-t border-line text-sm group/d">
        <summary className="inline-flex items-center gap-1.5 min-h-11 cursor-pointer text-muted hover:text-ink font-medium select-none list-none [&::-webkit-details-marker]:hidden transition-colors duration-(--dur-fast) motion-reduce:transition-none">
          <svg {...iconProps} className="w-4 h-4 transition-transform duration-(--dur-base) ease-(--ease-soft) group-open/d:rotate-90 rtl:-scale-x-100 rtl:group-open/d:-rotate-90 motion-reduce:transition-none">
            <path d="M9 6l6 6-6 6" />
          </svg>
          {m.admin.chart.table}
        </summary>
        <div className="mt-1 max-h-64 overflow-y-auto rounded-[12px] ring-1 ring-line" tabIndex={0} role="region" aria-label={title}>
          <table className="w-full">
            <caption className="sr-only">{`${title} · ${caption}`}</caption>
            <thead className="sticky top-0 bg-surface text-xs text-muted shadow-[inset_0_-1px_0_var(--color-line)]">
              <tr>
                <th scope="col" className="text-start font-medium px-3 py-2">{m.admin.chart.day}</th>
                {series.map((x) => (
                  <th key={x.key} scope="col" className="text-end font-medium px-3 py-2">{x.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {dayLong.map((_, j) => {
                const i = n - 1 - j; // newest first
                return (
                  <tr key={i}>
                    <th scope="row" className="text-start font-normal px-3 py-1.5">{dayLong[i]}</th>
                    {series.map((x) => (
                      <td key={x.key} className="text-end tabular-nums px-3 py-1.5 whitespace-nowrap">{x.shown[i]}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
