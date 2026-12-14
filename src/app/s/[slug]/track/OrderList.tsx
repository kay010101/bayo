"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { dateFmt, money } from "@/i18n/format";
import type { TrackedOrder } from "./actions";

/** A row per order: ref, date, total, status. Each row opens the order page (timeline, details). */
export function OrderList({ slug, orders }: { slug: string; orders: (Pick<TrackedOrder, "ref" | "at"> & Partial<TrackedOrder>)[] }) {
  const { m, locale } = useI18n();
  const day = dateFmt(locale, { dateStyle: "medium" });

  return (
    <ul className="grid gap-2">
      {orders.map((o) => (
        <li key={o.ref}>
          <Link
            href={`/s/${slug}/order/${o.ref}`}
            className="sf-card flex items-center justify-between gap-3 p-4 min-h-16 hover:opacity-90"
          >
            <span className="min-w-0">
              <span dir="ltr" className="block font-bold tracking-wide">
                {o.ref}
              </span>
              <span className="sf-muted block text-sm">
                <time dateTime={o.at}>{day.format(new Date(o.at))}</time>
                {o.total !== undefined && (
                  <>
                    {m.store.listSep}
                    <span className="whitespace-nowrap">{money(o.total, locale)}</span>
                  </>
                )}
              </span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {o.status && (
                <span className={`sf-pill whitespace-nowrap text-sm ${o.status === "cancelled" ? "sf-bad" : ""}`}>
                  {m.common.orderStatus[o.status] ?? o.status}
                </span>
              )}
              {/* A chevron that points "forward" in both directions. */}
              <svg viewBox="0 0 24 24" className="w-4 h-4 sf-muted rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m9 6 6 6-6 6" />
              </svg>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
