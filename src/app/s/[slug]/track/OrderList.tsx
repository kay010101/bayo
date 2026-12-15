"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { money } from "@/i18n/format";
import { dayText } from "../_ui/dates";
import type { TrackedOrder } from "./actions";

/** A row per order: ref, date, total, status. Each row opens the order page (timeline, details). */
export function OrderList({ slug, orders }: { slug: string; orders: (Pick<TrackedOrder, "ref" | "at"> & Partial<TrackedOrder>)[] }) {
  const { m, locale } = useI18n();

  return (
    <ul className="grid gap-2.5">
      {orders.map((o) => (
        <li key={o.ref}>
          <Link
            href={`/s/${slug}/order/${o.ref}`}
            className="sf-rowlink sf-card flex items-center justify-between gap-3 px-4 py-3.5 min-h-[4.25rem]"
          >
            <span className="min-w-0">
              <span dir="ltr" className="block w-fit font-mono font-bold tracking-wider">
                {o.ref}
              </span>
              <span className="sf-muted block text-sm tabular-nums">
                {/* Each run isolated, so a date, a separator and "15,000 د.ع" keep their own order in RTL and LTR. */}
                <bdi>
                  <time dateTime={o.at}>{dayText(o.at, locale)}</time>
                </bdi>
                {o.total !== undefined && (
                  <>
                    {m.store.listSep}
                    <bdi className="whitespace-nowrap">{money(o.total, locale)}</bdi>
                  </>
                )}
              </span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {o.status && (
                <span className={`sf-pill whitespace-nowrap text-sm font-medium ${o.status === "cancelled" ? "sf-bad" : ""}`} style={{ background: "var(--sf-bg)" }}>
                  {m.common.orderStatus[o.status] ?? o.status}
                </span>
              )}
              {/* A chevron that points "forward" in both directions. */}
              <svg viewBox="0 0 24 24" className="w-4 h-4 sf-muted rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m9 6 6 6-6 6" />
              </svg>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
