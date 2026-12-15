import type { Locale } from "@/i18n/config";
import { count, dateFmt, f, money, num, type CountForms } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import type { Messages } from "@/i18n/messages";
import { storeAccess } from "@/lib/platform";
import type { Store } from "@/lib/db";
import Link from "next/link";
import { badgeCls, iconProps, TONES, type Tone } from "./tones";

/** "{n} يوم" / "1 day" / "3 days": picks the form for n (Arabic dual/few aware, see count()) and fills it in. */
export function plural(n: number, forms: CountForms, locale: Locale) {
  return count(n, forms, locale);
}

/**
 * Payment notes are the admin's own words, except the codes the system writes for self-serve payments
 * ("self-serve", "self-serve:transfer", …): those are shown in the admin's language, named by how the merchant paid.
 */
export function paymentNote(note: string | null | undefined, method: string, codes: Messages["admin"]["fixes"]["noteCodes"]) {
  const n = (note ?? "").trim();
  if (!/^(self[-_ ]?serve|selfserve|auto|system)\b/i.test(n)) return n;
  return method === "transfer" ? codes.selfServeTransfer : method === "wayl" ? codes.selfServeWayl : codes.selfServe;
}

/**
 * What an admin_audit row stored, as one short line: the suspend or rejection reason, the payment, the days added,
 * the slug change, the prices saved, the address of a sign-in. Empty when the row stored nothing worth showing.
 */
export function auditDetail(action: string, detail: Record<string, unknown> | null | undefined, m: Messages, locale: Locale) {
  const d = detail ?? {};
  const x = m.admin.fixes.detail;
  const s = (k: string) => (typeof d[k] === "string" ? (d[k] as string).trim() : "");
  const n = (k: string) => (typeof d[k] === "number" && Number.isFinite(d[k]) ? (d[k] as number) : null);
  const plan = (p: string) => m.common.plans[p] ?? p;
  switch (action) {
    case "suspend":
    case "reject_subscription":
      return s("reason") ? f(x.reason, { reason: s("reason") }) : "";
    case "record_payment":
    case "confirm_subscription": {
      const months = n("months");
      const amount = n("amount");
      return [
        s("plan") && plan(s("plan")),
        months != null && count(months, m.admin.count.months, locale),
        amount != null && money(amount, locale),
        s("method") && (m.admin.methods[s("method")] ?? s("method")),
      ].filter(Boolean).join(" · ");
    }
    case "extend_trial":
    case "free_days": {
      const days = n("days");
      return days != null ? `+${count(days, m.admin.count.days, locale)}${s("plan") ? ` · ${plan(s("plan"))}` : ""}` : "";
    }
    case "change_slug":
      return s("from") && s("to") ? f(x.slug, { from: s("from"), to: s("to") }) : "";
    case "delete_store":
      return s("slug") ? `/s/${s("slug")}` : "";
    case "settings": {
      const b = n("price_basic");
      const p = n("price_pro");
      const t = n("trial_days");
      if (b == null || p == null || t == null) return "";
      return f(x.settings, {
        basic: `${plan("basic")} ${money(b, locale)}`,
        pro: `${plan("pro")} ${money(p, locale)}`,
        trial: count(t, m.admin.count.days, locale),
      });
    }
    case "login":
    case "login_failed":
    case "merchant_login_failed":
      return s("ip") && s("ip") !== "unknown" ? f(x.ip, { ip: s("ip") }) : "";
    default:
      return s("reason") ? f(x.reason, { reason: s("reason") }) : "";
  }
}

type AccessFields = Pick<Store, "status" | "suspended_reason" | "plan" | "trial_ends_at" | "plan_ends_at">;

/** One badge that says what state a store is in, with words, never color alone. */
export async function StoreBadge({ store }: { store: AccessFields }) {
  const { m, locale } = await getI18n();
  const t = m.admin.state;
  const a = storeAccess(store);
  let tone: Tone;
  let label: string;
  if (a.state === "suspended") { tone = "bad"; label = t.suspended; }
  else if (a.state === "trial_expired") { tone = "warn"; label = t.trialExpired; }
  else if (a.state === "plan_expired") { tone = "warn"; label = t.planExpired; }
  else {
    tone = a.kind === "trial" ? "info" : "good";
    const plan = m.common.plans[a.kind === "trial" ? "trial" : store.plan] ?? store.plan;
    label = a.daysLeft != null ? f(t.withDays, { plan, days: plural(a.daysLeft, m.admin.count.days, locale) }) : plan;
  }
  return <Badge tone={tone}>{label}</Badge>;
}

export function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`${badgeCls} ${TONES[tone]}`}>{children}</span>;
}

/** Order status badge: the same tone per status as the merchant dashboard (STATE_TONE.order in dashboard/_ui/kit.tsx). Words first, colour second. */
const ORDER_TONE: Record<string, Tone> = { new: "info", confirmed: "sky", shipped: "warn", delivered: "good", cancelled: "neutral" };
export async function OrderBadge({ status }: { status: string }) {
  const { m } = await getI18n();
  return <Badge tone={ORDER_TONE[status] ?? "neutral"}>{m.common.orderStatus[status] ?? status}</Badge>;
}

/** The top of every admin page: title, one muted line, and the page's own controls on the end side. */
export function PageHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] sm:text-3xl font-bold">{title}</h1>
        {sub && <p className="mt-1.5 text-muted max-w-2xl">{sub}</p>}
      </div>
      {children}
    </header>
  );
}

/** Title row of a section inside a page. */
export function SectionHead({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="text-xl font-bold">{title}</h2>
      {children}
    </div>
  );
}

/** Search box with its button inside one pill-less field row. Hidden inputs keep the current filter. */
export function SearchForm({ q, placeholder, label, button, hidden }: { q: string; placeholder: string; label: string; button: string; hidden?: Record<string, string> }) {
  return (
    <form className="flex gap-2 w-full sm:w-auto" role="search">
      {Object.entries(hidden ?? {}).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <div className="relative flex-1 sm:flex-none min-w-0">
        <svg {...iconProps} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto w-[18px] h-[18px] text-muted">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        {/* Named by aria-label; the visible "Search" button beside it says what the box is for. */}
        <input name="q" type="search" defaultValue={q} placeholder={placeholder} className="input ps-11 min-w-0 sm:w-80" aria-label={label} />
      </div>
      <button className="btn btn-primary shrink-0 active:scale-[0.98] motion-reduce:active:scale-100">{button}</button>
    </form>
  );
}

/** Filter pills. The current one is marked with aria-current and a filled pill. */
export function FilterTabs({ label, items }: { label: string; items: { key: string; href: string; label: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex gap-2 overflow-x-auto py-1.5 -mx-4 px-4 md:-mx-1.5 md:px-1.5 [scrollbar-width:none]">
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          aria-current={it.current ? "page" : undefined}
          className={`shrink-0 rounded-full px-4 min-h-10 [@media(pointer:coarse)]:min-h-11 grid place-items-center text-sm font-medium transition-[background-color,box-shadow,color,scale] duration-(--dur-fast) ease-(--ease-soft) active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
            it.current ? "bg-ink text-paper" : "bg-surface text-muted ring-1 ring-line hover:text-ink hover:ring-field"
          }`}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

/** Previous / page x of y / next. Arrows point with the reading direction. */
export async function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  const { m, locale } = await getI18n();
  const btn = "btn btn-sm btn-quiet min-h-11";
  const arrow = (d: string) => (
    <svg {...iconProps} className="w-4 h-4 rtl:-scale-x-100">
      <path d={d} />
    </svg>
  );
  return (
    <nav aria-label={m.admin.pager.label} className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm">
      <span className="justify-self-start">
        {page > 1 && <Link className={btn} href={href(page - 1)}>{arrow("M15 18l-6-6 6-6")}{m.admin.pager.prev}</Link>}
      </span>
      <span className="text-muted tabular-nums">{f(m.admin.pager.page, { page: num(page, locale), pages: num(pages, locale) })}</span>
      <span className="justify-self-end">
        {page < pages && <Link className={btn} href={href(page + 1)}>{m.admin.pager.next}{arrow("M9 6l6 6-6 6")}</Link>}
      </span>
    </nav>
  );
}

/** A dismiss-less note at the top of a page after an action (role=status: read out once). */
export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className={`flex items-start gap-2.5 rounded-[20px] px-4 py-3 text-sm font-medium ${TONES.good}`}>
      <svg {...iconProps} className="w-5 h-5 shrink-0 mt-px">
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12.5l2.7 2.7L16 9.8" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

/**
 * One number. `featured` is the tile the page is about (dark, bigger); the rest stay quiet.
 * Money tiles pass `wide` so a long amount never wraps on a phone.
 */
export function Stat({ label, value, sub, featured, wide }: { label: string; value: string; sub?: string; featured?: boolean; wide?: boolean }) {
  return (
    <div
      className={`rounded-[28px] p-5 sm:p-6 flex flex-col ${wide ? "col-span-2" : ""} ${
        featured
          ? "bg-ink text-paper dark:bg-chip dark:text-ink shadow-soft"
          : "panel"
      }`}
    >
      <p className={`text-sm ${featured ? "opacity-80" : "text-muted"}`}>{label}</p>
      <p className={`mt-2 font-bold display tabular-nums leading-none whitespace-nowrap ${featured ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl"}`}>
        {value}
      </p>
      {sub && <p className={`mt-auto pt-3 text-xs text-pretty ${featured ? "opacity-80" : "text-muted"}`}>{sub}</p>}
    </div>
  );
}

/**
 * Daily bars for the last N days: one series, hover tooltip, rounded data ends, 2px gaps.
 * Time runs left to right (oldest left, today right) in every language.
 * The bars are a picture for the mouse; the same numbers are in a real table under "show the numbers", which
 * keyboard and screen-reader users reach in one stop instead of tabbing through 30 bars.
 */
export async function DailyBars({ title, data, unit }: { title: string; data: { day: string; n: number }[]; unit: CountForms }) {
  const { m, locale, dir } = await getI18n();
  const max = Math.max(1, ...data.map((d) => d.n));
  const total = data.reduce((s, d) => s + d.n, 0);
  // Days arrive as "YYYY-MM-DD" (already Baghdad days), so format them in UTC to keep the date.
  const dayFmt = dateFmt(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const summary = f(m.admin.chart.lastDays, { total: plural(total, unit, locale), days: num(data.length, locale) });
  return (
    <figure className="panel p-5 sm:p-6">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted tabular-nums">{summary}</span>
      </figcaption>
      <div className="mt-9 relative h-36" dir="ltr" aria-hidden>
        {/* Two hairlines only: the top of the scale (with its number) and the baseline. */}
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-line" />
        <span className="absolute -top-5 left-0 text-[11px] leading-none text-muted tabular-nums">{num(max, locale)}</span>
        <div className="absolute inset-x-0 bottom-0 border-t border-line" />
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {data.map((d) => {
            const day = dayFmt.format(new Date(d.day));
            return (
              <div key={d.day} className="group relative flex-1 h-full flex items-end">
                <div
                  className="w-full rounded-t-[4px] bg-bayo opacity-90 group-hover:opacity-100 group-hover:bg-bayo-deep transition-[background-color,opacity] duration-(--dur-fast) motion-reduce:transition-none"
                  style={{ height: d.n ? `${Math.max(3, (d.n / max) * 100)}%` : "0" }}
                />
                <div
                  className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block whitespace-nowrap rounded-[10px] bg-ink text-paper shadow-float text-xs px-2.5 py-1.5 z-20 tabular-nums"
                  dir={dir}
                >
                  {day} · <b>{plural(d.n, unit, locale)}</b>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted tabular-nums" dir="ltr" aria-hidden>
        <span>{data[0] && dayFmt.format(new Date(data[0].day))}</span>
        <span>{m.admin.chart.today}</span>
      </div>
      <details className="mt-3 pt-1 border-t border-line text-sm group/d">
        <summary className="inline-flex items-center gap-1.5 min-h-11 cursor-pointer text-muted hover:text-ink font-medium select-none list-none [&::-webkit-details-marker]:hidden transition-colors duration-(--dur-fast)">
          <svg {...iconProps} className="w-4 h-4 transition-transform duration-(--dur-base) ease-(--ease-soft) group-open/d:rotate-90 rtl:-scale-x-100 rtl:group-open/d:-rotate-90 motion-reduce:transition-none">
            <path d="M9 6l6 6-6 6" />
          </svg>
          {m.admin.chart.table}
        </summary>
        <div className="mt-1 max-h-64 overflow-y-auto rounded-[12px] ring-1 ring-line" tabIndex={0} role="region" aria-label={title}>
          <table className="w-full">
            <caption className="sr-only">{`${title}: ${summary}`}</caption>
            <thead className="sticky top-0 bg-surface text-xs text-muted shadow-[inset_0_-1px_0_var(--color-line)]">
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

const EMPTY_ICON = {
  inbox: "M4 13h4l2 3h4l2-3h4M5.5 5h13L20 13v6H4v-6z",
  search: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l2.7 2.7L16 9.8",
  clock: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
} as const;

/** Friendly empty state: a quiet icon, one sentence, and at most one action. */
export function Empty({ children, icon = "inbox", action }: { children: React.ReactNode; icon?: keyof typeof EMPTY_ICON; action?: React.ReactNode }) {
  return (
    <div className="panel px-6 py-10 grid justify-items-center gap-3 text-center">
      <span className="grid place-items-center w-12 h-12 rounded-full bg-chip text-muted" aria-hidden>
        <svg {...iconProps} className="w-6 h-6">
          <path d={EMPTY_ICON[icon]} />
        </svg>
      </span>
      <p className="text-muted max-w-sm">{children}</p>
      {action}
    </div>
  );
}
