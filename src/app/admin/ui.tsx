import { storeAccess, PLANS } from "@/lib/platform";
import type { Store } from "@/lib/db";

export const fmtDate = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium", timeZone: "Asia/Baghdad" });
export const fmtDateTime = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad" });
export const num = (n: number) => n.toLocaleString("en-US");

type AccessFields = Pick<Store, "status" | "suspended_reason" | "plan" | "trial_ends_at" | "plan_ends_at">;

const TONES = {
  good: "bg-[#e3f4ec] text-[#14653f]",
  warn: "bg-[#fff3c4] text-[#7a5a00]",
  bad: "bg-[#fbe4e8] text-[#9b1c33]",
  info: "bg-[#ebe6ff] text-[#3a1bd1]",
} as const;

/** One badge that says what state a store is in, with words, never color alone. */
export function StoreBadge({ store }: { store: AccessFields }) {
  const a = storeAccess(store);
  let tone: keyof typeof TONES;
  let label: string;
  if (a.state === "suspended") { tone = "bad"; label = "موقوف"; }
  else if (a.state === "trial_expired") { tone = "warn"; label = "انتهت التجربة"; }
  else if (a.state === "plan_expired") { tone = "warn"; label = "انتهى الاشتراك"; }
  else if (a.kind === "trial") { tone = "info"; label = `تجربة · ${a.daysLeft} يوم`; }
  else { tone = "good"; label = `${PLANS[store.plan] ?? store.plan}${a.daysLeft != null ? ` · ${a.daysLeft} يوم` : ""}`; }
  return <span className={`inline-flex items-center rounded-full px-2.5 h-6 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>{label}</span>;
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="panel p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl sm:text-3xl font-bold display tabular-nums whitespace-nowrap">
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-muted text-pretty">{sub}</p>}
    </div>
  );
}

/** Daily bars for the last N days: one series, hover tooltip, rounded data ends, 2px gaps. */
export function DailyBars({ title, data, unit }: { title: string; data: { day: string; n: number }[]; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  const total = data.reduce((s, d) => s + d.n, 0);
  const dayFmt = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <figure className="panel p-5">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">
          {num(total)} {unit} بآخر {data.length} يوم
        </span>
      </figcaption>
      <div className="mt-5 relative h-36" dir="ltr">
        <div className="absolute inset-x-0 bottom-0 border-t border-line" aria-hidden />
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {data.map((d) => (
            <div key={d.day} className="group relative flex-1 h-full flex items-end" tabIndex={0} aria-label={`${dayFmt.format(new Date(d.day))}: ${d.n} ${unit}`}>
              <div
                className="w-full rounded-t-[4px] bg-bayo group-hover:bg-bayo-deep group-focus:bg-bayo-deep"
                style={{ height: d.n ? `${Math.max(3, (d.n / max) * 100)}%` : "0" }}
              />
              <div className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block group-focus:block whitespace-nowrap rounded-lg bg-ink text-paper text-xs px-2.5 py-1.5 z-10" dir="rtl">
                {dayFmt.format(new Date(d.day))} · <b>{d.n}</b> {unit}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted" dir="ltr">
        <span>{data[0] && dayFmt.format(new Date(data[0].day))}</span>
        <span>اليوم</span>
      </div>
    </figure>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="panel p-8 text-muted">{children}</p>;
}
