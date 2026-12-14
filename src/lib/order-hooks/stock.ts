// Owned by the inventory feature. Called by the order API inside the order transaction.
import type { TransactionSql } from "postgres";
import type { OrderItem } from "@/lib/db";

export type StockResult = { ok: true } | { ok: false; productName: string; left: number };

/** Take the ordered quantities out of stock (only for products that track stock). Must not oversell under concurrency. */
export async function reserveStock(tx: TransactionSql, storeId: string, items: OrderItem[]): Promise<StockResult> {
  void tx; void storeId; void items;
  return { ok: true }; // implemented by the inventory feature
}
