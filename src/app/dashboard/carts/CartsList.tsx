"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { Avatar, Badge, BTN_WHATSAPP, EmptyState, Icon, type Tone } from "../_ui/kit";
import { markContacted } from "./actions";

export type CartRow = {
  id: string;
  name: string;
  /** 9647XXXXXXXXX, for wa.me. */
  phone: string;
  phoneText: string;
  gov: string;
  /** "Shirt (Red) × 2، Shoes × 1 +2 more", in the dashboard's language. */
  items: string;
  value: string;
  /** Small label under the value ("قيمة الطلب" on recovered carts), "" for none. */
  valueLabel: string;
  /** Products after the store's automatic offers: the amount a coupon's minimum is checked against at checkout. */
  afterOffers: number;
  /** Recovered after the merchant's WhatsApp message. */
  afterMessage: boolean;
  ago: string;
  status: "new" | "contacted" | "recovered";
  orderRef: string | null;
  /** The WhatsApp message in the store's language; the coupon line (if any) goes between the two parts. */
  message: { before: string; after: string };
};
export type CartCoupon = { code: string; min: number; label: string; line: string };

const TONE: Record<CartRow["status"], Tone> = { new: "warn", contacted: "sky", recovered: "good" };

export function CartsList({ tab, rows, coupons }: { tab: "open" | "recovered"; rows: CartRow[]; coupons: CartCoupon[] }) {
  const { m } = useI18n();
  const t = m.dashboard.carts;
  const [coupon, setCoupon] = useState("");
  const [contacted, setContacted] = useState<Set<string>>(() => new Set());
  const [, start] = useTransition();
  const picked = coupons.find((c) => c.code === coupon) ?? null;

  if (!rows.length)
    return (
      <EmptyState icon={tab === "open" ? "bag" : "receipt"}>
        {tab === "open" ? t.empty : t.emptyRecovered}
      </EmptyState>
    );

  const waHref = (r: CartRow) => {
    // Same rule as the checkout: the coupon's minimum counts after automatic offers.
    const extra = picked && r.afterOffers >= picked.min ? `\n${picked.line}` : "";
    return `https://wa.me/${r.phone}?text=${encodeURIComponent(`${r.message.before}${extra}\n${r.message.after}`)}`;
  };

  return (
    <div className="grid gap-4">
      {tab === "open" && (
        <div className="panel p-4 md:p-5">
          {coupons.length ? (
            <label className="field max-w-sm">
              <span>{t.couponLabel}</span>
              <select className="input min-h-11" value={coupon} onChange={(e) => setCoupon(e.target.value)}>
                <option value="">{t.couponNone}</option>
                {coupons.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <small>{t.couponHint}</small>
            </label>
          ) : (
            <p className="text-sm text-muted leading-relaxed">{t.noCoupons}</p>
          )}
        </div>
      )}

      <ul className="grid gap-3">
        {rows.map((r) => {
          const status = r.status === "new" && contacted.has(r.id) ? "contacted" : r.status;
          const name = r.name || t.noName;
          return (
            <li key={r.id} className="panel p-4 md:p-5 grid gap-3">
              <div className="flex items-start gap-3">
                <Avatar name={name} dim={!r.name} />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold truncate max-w-full">{name}</span>
                    <Badge tone={TONE[status]} dot={status === "new"}>
                      {t.status[status]}
                    </Badge>
                    {r.afterMessage && <Badge tone="info">{t.afterMessage}</Badge>}
                  </div>
                  {/* Phone and governorate on one line (the dot belongs to the governorate, so it never dangles), time below. */}
                  <p className="mt-0.5 text-sm text-muted">
                    <bdi dir="ltr" className="tabular-nums">
                      {r.phoneText}
                    </bdi>
                    {r.gov && (
                      <span className="whitespace-nowrap">
                        <span aria-hidden className="mx-1.5">·</span>
                        {r.gov}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-muted">{r.ago}</p>
                </div>
                <span className="shrink-0 text-end">
                  <span className="block font-bold tabular-nums whitespace-nowrap">{r.value}</span>
                  {r.valueLabel && <span className="block text-xs text-muted">{r.valueLabel}</span>}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-ink/85 line-clamp-2 [overflow-wrap:anywhere]">{r.items}</p>
              <div className="flex flex-wrap gap-2">
                {r.orderRef ? (
                  <Link
                    href={`/dashboard/orders?q=${encodeURIComponent(r.orderRef)}#${encodeURIComponent(r.orderRef)}`}
                    className="btn btn-sm btn-quiet min-h-11 sm:min-h-9"
                  >
                    <Icon name="receipt" />
                    {f(t.openOrder, { ref: r.orderRef })}
                  </Link>
                ) : (
                  <a
                    href={waHref(r)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={f(t.whatsappLabel, { name })}
                    className={`btn btn-sm ${BTN_WHATSAPP} min-h-11 sm:min-h-9 max-sm:w-full active:scale-[0.98] motion-reduce:active:scale-100`}
                    onClick={() => {
                      setContacted((cur) => new Set(cur).add(r.id));
                      start(async () => {
                        await markContacted(r.id).catch(() => null);
                      });
                    }}
                  >
                    <Icon name="chat" />
                    {t.whatsapp}
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
