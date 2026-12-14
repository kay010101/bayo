import Link from "next/link";
import { AUDIT_LABEL } from "@/lib/admin";
import { sql } from "@/lib/db";
import { Empty, fmtDateTime } from "../../ui";

export const metadata = { title: "السجل" };

export default async function Activity() {
  const rows = await sql<{ id: string; action: string; target_type: string; target_id: string; detail: Record<string, unknown>; created_at: Date; admin: string | null; store: string | null }[]>`
    select l.*, a.name as admin, s.name as store from admin_audit l
    left join admins a on a.id = l.admin_id
    left join stores s on l.target_type = 'store' and s.id::text = l.target_id
    order by l.created_at desc limit 200`;
  return (
    <div>
      <h1 className="text-3xl font-bold">سجل الأدمن</h1>
      <p className="text-muted mt-1">كل تغيير سواه أي أدمن، وكل محاولة دخول فاشلة.</p>
      <div className="mt-6">
        {rows.length === 0 ? <Empty>السجل فارغ.</Empty> : (
          <ul className="panel divide-y divide-line">
            {rows.map((l) => (
              <li key={l.id} className="p-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-semibold">{l.admin ?? (l.action === "login_failed" ? "مجهول" : "—")}</span>
                <span className={l.action === "login_failed" ? "text-bad" : ""}>{AUDIT_LABEL[l.action] ?? l.action}</span>
                {l.target_type === "store" && (l.store ? (
                  <Link href={`/admin/stores/${l.target_id}`} className="text-bayo hover:underline underline-offset-4">{l.store}</Link>
                ) : <span className="text-muted">{String(l.detail?.name ?? "متجر محذوف")}</span>)}
                {l.action === "login_failed" && <span className="text-muted" dir="ltr">{l.target_id}</span>}
                <span className="ms-auto text-xs text-muted">{fmtDateTime.format(new Date(l.created_at))}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
