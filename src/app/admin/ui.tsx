import type { Locale } from "@/i18n/config";
import { dateFmt, f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { storeAccess } from "@/lib/platform";
import type { Store } from "@/lib/db";

type Forms = { one: string; other: string };

/** "{n} يوم" / "1 day" / "3 days": picks the form for n and fills it with a formatted number. */
export function plural(n: number, forms: Forms, locale: Locale) {
  return f(n === 1 ? forms.one : forms.other, { n: num(n, locale) });
}

type AccessFields = Pick<Store, "status" | "suspended_reason" | "plan" | "trial_ends_at" | "plan_ends_at">;

// Soft fills with dark text in light mode; deep fills with light text in dark mode. All pairs pass 4.5:1.
const TONES = {
  good: "bg-[#e3f4ec] text-[#14653f] dark:bg-[#143a2b] dark:text-[#8ee6b9]",
  warn: "bg-[#fff3c4] text-[#7a5a00] dark:bg-[#3d3210] dark:text-[#ffd96b]",
  bad: "bg-[#fbe4e8] text-[#9b1c33] dark:bg-[#431823] dark:text-[#ffa3b2]",
  info: "bg-[#ebe6ff] text-[#3a1bd1] dark:bg-[#2c2357] dark:text-[#c9bdff]",
} as const;

/** One badge that says what state a store is in, with words, never color alone. */
export async function StoreBadge({ store }: { store: AccessFields }) {
  const { m, locale } = await getI18n();
  const t = m.admin.state;
  const a = storeAccess(store);
  let tone: keyof typeof TONES;
  let label: string;
  if (a.state === "suspended") { tone = "bad"; label = t.suspended; }
  else if (a.state === "trial_expired") { tone = "warn"; label = t.trialExpired; }
  else if (a.state === "plan_expired") { tone = "warn"; label = t.planExpired; }
  else {
    tone = a.kind === "trial" ? "info" : "good";
    const plan = m.common.plans[a.kind === "trial" ? "trial" : store.plan] ?? store.plan;
    label = a.daysLeft != null ? f(t.withDays, { plan, days: plural(a.daysLeft, m.admin.count.days, locale) }) : plan;
  }
  return <span className={`inline-flex items-center rounded-full px-2.5 h-6 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>{label}</span>;
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="panel p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-xl sm:text-3xl font-bold display tabular-nums">
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-muted text-pretty">{sub}</p>}
    </div>
  );
}

/**
 * Daily bars for the last N days: one series, hover tooltip, rounded data ends, 2px gaps.
 * Time runs left to right (oldest left, today right) in every language.
 * The bars are a picture for the mouse; the same numbers are in a real table under "show the numbers", which
 * keyboard and screen-reader users reach in one stop instead of tabbing through 30 bars.
 */
export async function DailyBars({ title, data, unit }: { title: string; data: { day: string; n: number }[]; unit: Forms }) {
  const { m, locale, dir } = await getI18n();
  const max = Math.max(1, ...data.map((d) => d.n));
  const total = data.reduce((s, d) => s + d.n, 0);
  // Days arrive as "YYYY-MM-DD" (already Baghdad days), so format them in UTC to keep the date.
  const dayFmt = dateFmt(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const summary = f(m.admin.chart.lastDays, { total: plural(total, unit, locale), days: num(data.length, locale) });
  return (
    <figure className="panel p-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">{summary}</span>
      </figcaption>
      <div className="mt-5 relative h-36" dir="ltr" aria-hidden>
        <div className="absolute inset-x-0 bottom-0 border-t border-line" />
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {data.map((d) => {
            const day = dayFmt.format(new Date(d.day));
            return (
              <div key={d.day} className="group relative flex-1 h-full flex items-end">
                <div
                  className="w-full rounded-t-[4px] bg-bayo group-hover:bg-bayo-deep"
                  style={{ height: d.n ? `${Math.max(3, (d.n / max) * 100)}%` : "0" }}
                />
                <div
                  className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block whitespace-nowrap rounded-lg bg-ink text-paper shadow-lg text-xs px-2.5 py-1.5 z-10"
                  dir={dir}
                >
                  {day} · <b>{plural(d.n, unit, locale)}</b>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted" dir="ltr" aria-hidden>
        <span>{data[0] && dayFmt.format(new Date(data[0].day))}</span>
        <span>{m.admin.chart.today}</span>
      </div>
      <details className="mt-3 text-sm group/d">
        <summary className="inline-flex items-center gap-1.5 min-h-11 cursor-pointer text-bayo font-medium select-none">
          <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 transition-transform group-open/d:rotate-90 rtl:-scale-x-100 rtl:group-open/d:-rotate-90 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
          {m.admin.chart.table}
        </summary>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-xl ring-1 ring-line" tabIndex={0} role="region" aria-label={title}>
          <table className="w-full">
            <caption className="sr-only">{`${title}: ${summary}`}</caption>
            <thead className="sticky top-0 bg-surface text-muted">
              <tr>
                <th scope="col" className="text-start font-medium px-3 py-2">{m.admin.chart.day}</th>
                <th scope="col" className="text-end font-medium px-3 py-2">{m.admin.chart.count}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...data].reverse().map((d) => (
                <tr key={d.day}>
                  <th scope="row" className="text-start font-normal px-3 py-1.5">{dayFmt.format(new Date(d.day))}</th>
                  <td className="text-end tabular-nums px-3 py-1.5">{num(d.n, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="panel p-8 text-muted">{children}</p>;
}
