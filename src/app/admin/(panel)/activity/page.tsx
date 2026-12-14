import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql } from "@/lib/db";
import { Empty } from "../../ui";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.activity };
}

export default async function Activity() {
  const { m, locale } = await getI18n();
  const t = m.admin.activity;
  const fmtDateTime = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const rows = await sql<{ id: string; action: string; target_type: string; target_id: string; detail: Record<string, unknown>; created_at: Date; admin: string | null; store: string | null }[]>`
    select l.*, a.name as admin, s.name as store from admin_audit l
    left join admins a on a.id = l.admin_id
    left join stores s on l.target_type = 'store' and s.id::text = l.target_id
    order by l.created_at desc limit 200`;
  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <p className="text-muted mt-1">{t.sub}</p>
      <div className="mt-6">
        {rows.length === 0 ? <Empty>{t.empty}</Empty> : (
          <ul className="panel divide-y divide-line">
            {rows.map((l) => {
              const failed = l.action === "login_failed" || l.action === "merchant_login_failed";
              return (
              <li key={l.id} className="p-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-semibold">{l.admin ?? (failed ? t.unknown : "—")}</span>
                <span className={failed ? "text-bad" : ""}>{m.admin.audit[l.action] ?? l.action}</span>
                {l.target_type === "store" && (l.store ? (
                  <Link href={`/admin/stores/${l.target_id}`} className="inline-flex items-center min-h-11 text-bayo underline underline-offset-4">{l.store}</Link>
                ) : <span className="text-muted">{String(l.detail?.name ?? t.deletedStore)}</span>)}
                {failed && <span className="text-muted" dir="ltr">{l.target_id}</span>}
                <time dateTime={new Date(l.created_at).toISOString()} className="ms-auto text-xs text-muted">{fmtDateTime.format(new Date(l.created_at))}</time>
              </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
