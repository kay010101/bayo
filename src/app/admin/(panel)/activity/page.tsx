import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { isUuid, sql } from "@/lib/db";
import { auditDetail, Empty, FilterTabs, PageHeader } from "../../ui";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.activity };
}

/** Filter chips by kind of action. Every audit action belongs to one group (failed sign-ins also to "logins"). */
const GROUPS = {
  stores: ["extend_trial", "free_days", "suspend", "unsuspend", "change_slug", "note", "reset_password", "impersonate", "delete_store", "set_plan"],
  money: ["record_payment", "confirm_subscription", "reject_subscription"],
  logins: ["login", "login_failed", "merchant_login_failed", "change_password"],
  failed: ["login_failed", "merchant_login_failed"],
  platform: ["settings", "add_admin"],
} as const;
type Group = keyof typeof GROUPS;
const isGroup = (v: string | undefined): v is Group => !!v && v in GROUPS;

export default async function Activity({ searchParams }: { searchParams: Promise<{ a?: string; by?: string }> }) {
  const [sp, { m, locale }] = await Promise.all([searchParams, getI18n()]);
  const t = m.admin.activity;
  const x = m.admin.fixes.log;
  const group = isGroup(sp.a) ? sp.a : "";
  const by = isUuid(sp.by) ? sp.by : "";
  const fmtDateTime = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });

  const [rows, admins] = await Promise.all([
    sql<{ id: string; action: string; target_type: string; target_id: string; detail: Record<string, unknown>; created_at: Date; admin: string | null; store: string | null }[]>`
      select l.*, a.name as admin, s.name as store from admin_audit l
      left join admins a on a.id = l.admin_id
      left join stores s on l.target_type = 'store' and s.id::text = l.target_id
      where true
      ${group ? sql`and l.action in ${sql([...GROUPS[group]])}` : sql``}
      ${by ? sql`and l.admin_id = ${by}` : sql``}
      order by l.created_at desc limit 200`,
    sql<{ id: string; name: string }[]>`select id, name from admins order by created_at`,
  ]);

  const href = (over: { a?: string; by?: string }) => {
    const u = new URLSearchParams();
    const a = "a" in over ? over.a : group;
    const b = "by" in over ? over.by : by;
    if (a) u.set("a", a);
    if (b) u.set("by", b);
    const s = u.toString();
    return `/admin/activity${s ? `?${s}` : ""}`;
  };

  // Group by Baghdad day, newest first (rows already arrive newest first).
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" });
  const dayFmt = dateFmt(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Baghdad" });
  const timeFmt = dateFmt(locale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Baghdad" });
  const todayKey = dayKey.format(new Date());
  const days: { key: string; rows: (typeof rows)[number][] }[] = [];
  for (const l of rows) {
    const key = dayKey.format(new Date(l.created_at));
    const last = days[days.length - 1];
    if (last?.key === key) last.rows.push(l);
    else days.push({ key, rows: [l] });
  }
  const filtered = !!(group || by);

  return (
    <div>
      <PageHeader title={t.title} sub={t.sub} />
      <div className="mt-6 grid gap-1">
        <FilterTabs
          label={x.actionLabel}
          items={[
            { key: "", href: href({ a: "" }), label: m.admin.all, current: !group },
            ...(Object.keys(GROUPS) as Group[]).map((g) => ({ key: g, href: href({ a: g }), label: x.groups[g], current: group === g })),
          ]}
        />
        {admins.length > 1 && (
          <FilterTabs
            label={x.adminLabel}
            items={[
              { key: "", href: href({ by: "" }), label: x.allAdmins, current: !by },
              ...admins.map((a) => ({ key: a.id, href: href({ by: a.id }), label: a.name, current: by === a.id })),
            ]}
          />
        )}
      </div>
      <div className="mt-6">
        {rows.length === 0 ? (
          <Empty
            icon={filtered ? "search" : "clock"}
            action={filtered && <Link href="/admin/activity" className="btn btn-sm btn-quiet min-h-11">{m.admin.all}</Link>}
          >
            {filtered ? x.emptyFilter : t.empty}
          </Empty>
        ) : (
          <div className="grid gap-8">
            {days.map((d) => (
              <section key={d.key} aria-labelledby={`day-${d.key}`}>
                <h2 id={`day-${d.key}`} className="sticky top-0 z-10 -mx-1 px-1 py-2 bg-paper/90 backdrop-blur-sm flex items-baseline gap-2 text-sm font-semibold">
                  <time dateTime={d.key}>{dayFmt.format(new Date(d.rows[0].created_at))}</time>
                  {d.key === todayKey && <span className="chip">{m.admin.chart.today}</span>}
                  <span className="ms-auto text-xs font-normal text-muted tabular-nums">{num(d.rows.length, locale)}</span>
                </h2>
                <ul className="mt-2 panel divide-y divide-line">
                  {d.rows.map((l) => {
                    const failed = l.action === "login_failed" || l.action === "merchant_login_failed";
                    const detail = auditDetail(l.action, l.detail, m, locale);
                    return (
                      <li key={l.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 sm:px-5 py-2 min-h-14 text-sm">
                        {/* The dot repeats what the words say (red = failed sign-in); it is decoration only. */}
                        <span className={`w-2 h-2 rounded-full ${failed ? "bg-bad" : "bg-line"}`} aria-hidden />
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-x-2">
                            <span className="font-semibold">{l.admin ?? (failed ? t.unknown : "—")}</span>
                            <span className={failed ? "text-bad font-medium" : ""}>{m.admin.audit[l.action] ?? l.action}</span>
                            {l.target_type === "store" && (l.store ? (
                              <Link href={`/admin/stores/${l.target_id}`} className="inline-flex items-center min-h-11 font-medium text-bayo underline decoration-transparent hover:decoration-current underline-offset-4 transition-[text-decoration-color] duration-(--dur-fast)">{l.store}</Link>
                            ) : <span className="text-muted">{String(l.detail?.name ?? t.deletedStore)}</span>)}
                            {failed && <bdi dir="ltr" className="text-muted tabular-nums break-all">{l.target_id}</bdi>}
                          </p>
                          {/* What the action stored (reason, amount, days, prices, address), on one quiet line. */}
                          {detail && <p className="-mt-1 pb-1 text-xs text-muted tabular-nums truncate" title={detail}>{detail}</p>}
                        </div>
                        <time dateTime={new Date(l.created_at).toISOString()} title={fmtDateTime.format(new Date(l.created_at))} className="text-xs text-muted tabular-nums whitespace-nowrap">{timeFmt.format(new Date(l.created_at))}</time>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
