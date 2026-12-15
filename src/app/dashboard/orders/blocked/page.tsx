import Link from "next/link";
import type { Metadata } from "next";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { getI18n } from "@/i18n/server";
import { dateFmt, f } from "@/i18n/format";
import { unblockPhone } from "../actions";
import { SubmitButton } from "@/components/FormBits";
import { EmptyState, PageHeader } from "../../_ui/kit";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.merchant.orderTools.blocked.title };
}

export default async function BlockedPhones() {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.merchant.orderTools.blocked;
  const fmt = dateFmt(locale, { dateStyle: "medium" });
  const rows = await sql<{ phone: string; reason: string; created_at: Date }[]>`
    select phone, reason, created_at from blocked_phones where store_id = ${store.id} order by created_at desc limit 500`;

  return (
    <div>
      <PageHeader title={t.title} sub={t.note} back={{ href: "/dashboard/orders", label: t.back }} />

      {rows.length === 0 ? (
        <EmptyState
          icon="block"
          className="mt-6"
          action={
            <Link href="/dashboard/orders" className="btn btn-sm btn-quiet min-h-11">
              {t.back}
            </Link>
          }
        >
          {t.empty}
        </EmptyState>
      ) : (
        <ul className="mt-6 panel divide-y divide-line overflow-hidden">
          {rows.map((r) => (
            <li key={r.phone} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
              <div className="flex-1 min-w-[12rem]">
                <p className="font-semibold tabular-nums">
                  <bdi dir="ltr">{displayPhone(r.phone)}</bdi>
                </p>
                {r.reason && <p dir="auto" className="text-sm [overflow-wrap:anywhere]">{r.reason}</p>}
                <p className="text-sm text-muted">{f(t.since, { date: fmt.format(new Date(r.created_at)) })}</p>
              </div>
              <form action={unblockPhone} className="max-sm:w-full">
                <input type="hidden" name="phone" value={r.phone} />
                <SubmitButton className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11" aria-label={f(t.unblockAria, { phone: displayPhone(r.phone) })}>
                  {t.unblock}
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
