import Link from "next/link";
import type { Metadata } from "next";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { getI18n } from "@/i18n/server";
import { dateFmt, f } from "@/i18n/format";
import { unblockPhone } from "../actions";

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
      <Link href="/dashboard/orders" className="inline-flex min-h-11 items-center gap-1 text-sm text-bayo">
        {/* Points "back" in both directions: flipped for RTL. */}
        <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        {t.back}
      </Link>
      <h1 className="mt-2 text-3xl font-bold">{t.title}</h1>
      <p className="mt-2 text-muted max-w-prose">{t.note}</p>

      {rows.length === 0 ? (
        <p className="mt-8 panel px-6 py-10 text-center text-muted">{t.empty}</p>
      ) : (
        <ul className="mt-6 panel divide-y divide-line">
          {rows.map((r) => (
            <li key={r.phone} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 sm:px-5">
              <div className="flex-1 min-w-[12rem]">
                <p className="font-semibold">
                  <bdi dir="ltr">{displayPhone(r.phone)}</bdi>
                </p>
                {r.reason && <p dir="auto" className="text-sm [overflow-wrap:anywhere]">{r.reason}</p>}
                <p className="text-sm text-muted">{f(t.since, { date: fmt.format(new Date(r.created_at)) })}</p>
              </div>
              <form action={unblockPhone} className="max-sm:w-full">
                <input type="hidden" name="phone" value={r.phone} />
                <button className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11" aria-label={f(t.unblockAria, { phone: displayPhone(r.phone) })}>
                  {t.unblock}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
