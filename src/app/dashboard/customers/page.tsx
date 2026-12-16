import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { count as plural, dateFmt, f, money, num, type CountForms } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { GOVERNORATES, displayPhone } from "@/lib/iraq";
import { planFeatures } from "@/lib/plan";
import { storeBaseUrl } from "@/lib/store-url";
import { absoluteUrl } from "@/lib/store-url/request";
import { ProLock } from "../_ui/ProLock";
import { Avatar, Badge, EmptyState, Icon, PageHeader, pill, pillRow } from "../_ui/kit";
import { GroupMessage } from "./GroupMessage";
import { SEGMENTS, customerQuery, customerTotals, findCustomers, parseCustomerFilter } from "./query";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.customers.title };
}

/** Rows shown per step of "show more" (the group message and CSV always cover the whole filtered list). */
const STEP = 50;

type SP = { seg?: string; gov?: string; q?: string; n?: string };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SP> }) {
  // Owner and staff.
  const { store, role } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.customers;
  const owner = role === "owner";
  const count = (forms: CountForms, n: number) => plural(n, forms, locale);
  const header = <PageHeader title={t.title} sub={t.intro} />;

  // ---- Basic: their real numbers as the teaser.
  if (!planFeatures(store).customers) {
    const totals = await customerTotals(store.id);
    const body =
      totals.customers > 0
        ? f(t.lock.body, {
            customers: count(t.results, totals.customers),
            repeat: totals.repeat > 0 ? count(t.lock.repeat, totals.repeat) : t.lock.repeatNone,
          })
        : t.lock.bodyNone;
    return (
      <div className="grid gap-6">
        {header}
        <ProLock
          title={t.lock.title}
          body={owner ? body : `${body} ${t.lock.staffNote}`}
          cta={owner ? t.lock.cta : t.lock.ctaStaff}
          href={owner ? undefined : "/dashboard"}
        />
      </div>
    );
  }

  const sp = await searchParams;
  const filter = parseCustomerFilter(sp);
  const shownMax = Math.min(1000, Math.max(STEP, Math.floor(Number(sp.n) / STEP) * STEP || STEP));
  const [totals, rows, storeLink] = await Promise.all([
    customerTotals(store.id),
    findCustomers(store.id, filter),
    // The store's link for the group message (its own domain when one is live).
    absoluteUrl(storeBaseUrl(store)),
  ]);
  const shown = rows.slice(0, shownMax);
  const filtered = filter.seg !== "all" || !!filter.gov || !!filter.q;

  const day = dateFmt(locale, { dateStyle: "medium" });
  const govName = (g: string) => m.common.governorates[g] ?? g;
  // The group message goes to customers: its starting text is in the store's default language.
  const storeLang = isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
  const recipients = rows.filter((r) => !r.blocked).map((r) => ({ name: r.name, phone: r.phone }));
  const csvRows = rows.map((r) => [
    r.name,
    displayPhone(r.phone),
    govName(r.governorate),
    String(r.orders),
    String(Math.round(r.spent)),
    day.format(new Date(r.first_at)),
    day.format(new Date(r.last_at)),
  ]);

  const tiles = [
    { key: "total", label: t.total, value: num(totals.customers, locale) },
    { key: "repeat", label: t.repeat, value: num(totals.repeat, locale) },
    { key: "spent", label: t.spent, value: money(totals.spent, locale), wide: true },
  ];

  return (
    <div className="grid gap-6 md:gap-8">
      {header}

      {totals.customers === 0 ? (
        <EmptyState icon="users">{t.empty}</EmptyState>
      ) : (
        <>
          <div role="group" aria-label={t.statsLabel} className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {tiles.map((s) => (
              <div key={s.key} className={`panel p-4 md:p-5 min-w-0 flex flex-col ${s.wide ? "col-span-2 md:col-span-1" : ""}`}>
                <div className="text-sm text-muted leading-snug">{s.label}</div>
                <div className="mt-auto pt-2 text-xl md:text-2xl font-bold leading-tight tabular-nums [overflow-wrap:anywhere]">{s.value}</div>
              </div>
            ))}
          </div>

          <section aria-labelledby="cust-list" className="grid gap-4">
            <h2 id="cust-list" className="sr-only">
              {t.title}
            </h2>
            <nav aria-label={t.filtersLabel} className={pillRow}>
              {SEGMENTS.map((s) => (
                <Link
                  key={s}
                  href={`/dashboard/customers${customerQuery({ ...filter, seg: s })}`}
                  scroll={false}
                  replace
                  aria-current={filter.seg === s ? "page" : undefined}
                  className={pill(filter.seg === s)}
                >
                  {t.seg[s]}
                </Link>
              ))}
            </nav>

            {/* Plain GET form: works before hydration, keeps the segment. */}
            <form role="search" action="/dashboard/customers" className="flex flex-wrap items-end gap-2">
              {filter.seg !== "all" && <input type="hidden" name="seg" value={filter.seg} />}
              <label className="field flex-1 min-w-[12rem]">
                <span className="sr-only">{t.search}</span>
                <input name="q" type="search" defaultValue={filter.q} placeholder={t.search} className="input min-h-11" autoComplete="off" />
              </label>
              <label className="field w-full sm:w-48">
                <span className="sr-only">{t.gov}</span>
                <select name="gov" defaultValue={filter.gov} className="input min-h-11">
                  <option value="">{t.allGovs}</option>
                  {GOVERNORATES.map((g) => (
                    <option key={g} value={g}>
                      {govName(g)}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn btn-sm btn-quiet min-h-11 max-sm:flex-1">
                <Icon name="search" />
                {t.searchBtn}
              </button>
              {(filter.q || filter.gov) && (
                <Link href={`/dashboard/customers${customerQuery({ seg: filter.seg })}`} className="btn btn-sm btn-quiet min-h-11 max-sm:flex-1">
                  {t.clear}
                </Link>
              )}
            </form>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted" role="status">
                {rows.length > shown.length ? f(t.showing, { shown: num(shown.length, locale), total: num(rows.length, locale) }) : count(t.results, rows.length)}
              </p>
            </div>

            {rows.length > 0 && (
              <GroupMessage
                key={customerQuery(filter)}
                recipients={recipients}
                blocked={rows.length - recipients.length}
                defaultText={f(messagesFor(storeLang).dashboard.customers.group.defaultText, { link: storeLink })}
                csvHeader={[t.csv.name, t.csv.phone, t.csv.governorate, t.csv.orders, t.csv.spent, t.csv.first, t.csv.last]}
                csvRows={csvRows}
                fileName={`${store.slug}-customers.csv`}
              />
            )}

            {rows.length === 0 ? (
              <EmptyState
                icon="users"
                action={
                  filtered ? (
                    <Link href="/dashboard/customers" className="btn btn-sm btn-quiet min-h-11">
                      {t.clear}
                    </Link>
                  ) : undefined
                }
              >
                {t.emptyFiltered}
              </EmptyState>
            ) : (
              <ul className="panel divide-y divide-line overflow-hidden">
                {shown.map((r) => {
                  const name = r.name || displayPhone(r.phone);
                  return (
                    <li key={r.phone}>
                      <Link
                        href={`/dashboard/customers/${r.phone}`}
                        aria-label={f(t.open, { name })}
                        className="flex items-center gap-3 px-4 md:px-5 py-3.5 transition-colors duration-(--dur-fast) motion-reduce:transition-none hover:bg-paper/60 active:bg-paper focus-visible:-outline-offset-2"
                      >
                        <Avatar name={name} dim={r.blocked} />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-medium truncate max-w-full">{name}</span>
                            {r.blocked && <Badge tone="bad">{t.blocked}</Badge>}
                          </div>
                          <p className="text-sm text-muted flex flex-wrap gap-x-2">
                            <bdi dir="ltr" className="tabular-nums">
                              {displayPhone(r.phone)}
                            </bdi>
                            {r.governorate && (
                              <>
                                <span aria-hidden>·</span>
                                <span>{govName(r.governorate)}</span>
                              </>
                            )}
                            <span aria-hidden>·</span>
                            <span>{f(t.last, { date: day.format(new Date(r.last_at)) })}</span>
                          </p>
                        </div>
                        <div className="shrink-0 text-end">
                          <div className="font-semibold tabular-nums whitespace-nowrap">{money(r.spent, locale)}</div>
                          <div className="text-xs text-muted whitespace-nowrap">{count(t.orders, r.orders)}</div>
                        </div>
                        <Icon name="chevron" className="w-4 h-4 text-muted max-sm:hidden" flip />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            {rows.length > shown.length && (
              <div className="flex justify-center">
                <Link
                  href={`/dashboard/customers${customerQuery(filter, { n: String(shown.length + STEP) })}`}
                  scroll={false}
                  replace
                  className="btn btn-sm btn-quiet min-h-11"
                >
                  {t.more}
                </Link>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
