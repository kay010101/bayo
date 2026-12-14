// Owned by the coupons feature. Called by the order API inside the order transaction.
import type { TransactionSql } from "postgres";

export type CouponResult =
  | { ok: true; code: string; discount: number }
  | { ok: false; reason: "invalid" | "expired" | "used_up" | "min_subtotal"; min?: number };

/**
 * Validate a coupon for this store and subtotal, and count one use.
 * Runs inside the transaction that inserts the order, so a rolled-back order doesn't burn a use.
 */
export async function redeemCoupon(tx: TransactionSql, storeId: string, rawCode: string, subtotal: number): Promise<CouponResult> {
  void tx; void storeId; void rawCode; void subtotal;
  return { ok: false, reason: "invalid" }; // implemented by the coupons feature
}
