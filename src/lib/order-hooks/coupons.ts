// Owned by the coupons feature. Called by the order API inside the order transaction.
import type { TransactionSql } from "postgres";
import { latinDigits } from "@/i18n/format";

export type CouponResult =
  | { ok: true; code: string; discount: number }
  | { ok: false; reason: "invalid" | "expired" | "used_up" | "min_subtotal"; min?: number };

export const COUPON_CODE_MAX = 40;

/**
 * One spelling per code, used both when the merchant saves a coupon and when a customer types it:
 * Arabic-Indic / Persian digits → 0-9, no spaces or control characters, Latin letters upper-cased, max 40 chars.
 * "  eid١٠ " → "EID10".
 */
export function normalizeCouponCode(raw: unknown) {
  return latinDigits(typeof raw === "string" ? raw : "")
    .normalize("NFKC")
    .replace(/[\s\u0000-\u001f\u007f​-‏‪-‮⁦-⁩﻿]/g, "")
    .toUpperCase()
    .slice(0, COUPON_CODE_MAX);
}

/** Discount in IQD for a subtotal: percent is rounded down, and a discount never exceeds the subtotal. */
export function couponDiscount(kind: "percent" | "fixed", value: number, subtotal: number) {
  const sub = Math.max(0, Math.floor(subtotal));
  const d = kind === "percent" ? Math.floor((sub * Math.min(value, 100)) / 100) : value;
  return Math.max(0, Math.min(d, sub));
}

type Row = {
  id: string;
  code: string;
  kind: "percent" | "fixed";
  value: number;
  min_subtotal: number;
  max_uses: number | null;
  used: number;
  expired: boolean;
};

/**
 * Validate a coupon for this store and subtotal, and count one use.
 * Runs inside the transaction that inserts the order, so a rolled-back order doesn't burn a use.
 * The row is locked (`for update`), so two orders racing for the last use can't both get it.
 */
export async function redeemCoupon(tx: TransactionSql, storeId: string, rawCode: string, subtotal: number): Promise<CouponResult> {
  const code = normalizeCouponCode(rawCode);
  if (!code) return { ok: false, reason: "invalid" };

  const [c] = await tx<Row[]>`
    select id, code, kind, value, min_subtotal, max_uses, used,
           (expires_at is not null and expires_at <= now()) as expired
    from coupons
    where store_id = ${storeId} and code = ${code} and active
    for update`;
  if (!c) return { ok: false, reason: "invalid" };
  if (c.expired) return { ok: false, reason: "expired" };
  if (c.max_uses != null && c.used >= c.max_uses) return { ok: false, reason: "used_up" };
  if (subtotal < c.min_subtotal) return { ok: false, reason: "min_subtotal", min: c.min_subtotal };

  const discount = couponDiscount(c.kind, c.value, subtotal);
  await tx`update coupons set used = used + 1 where id = ${c.id}`;
  return { ok: true, code: c.code, discount };
}
