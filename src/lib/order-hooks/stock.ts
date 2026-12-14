// Owned by the inventory feature. Called by the order API inside the order transaction.
import type { TransactionSql } from "postgres";
import type { OrderItem } from "@/lib/db";

export type StockResult = { ok: true } | { ok: false; productName: string; left: number };

/**
 * Take the ordered quantities out of stock (only for products that track stock). Must not oversell under concurrency.
 *
 * How it stays correct with many orders at once: each product is one conditional UPDATE
 * (`stock >= qty`) inside the caller's transaction. Postgres takes the row lock for it, so a parallel
 * order for the same product waits, then re-checks the condition against the committed value.
 * Products are updated in id order so two carts with the same products can't deadlock each other.
 * If one product can't be covered we return a failure; the caller throws, so the transaction rolls back
 * and the products already taken out in this call come back.
 */
export async function reserveStock(tx: TransactionSql, storeId: string, items: OrderItem[]): Promise<StockResult> {
  // One total per product: the same product can sit on several lines (different size/colour).
  const wanted = new Map<string, { qty: number; name: string }>();
  for (const it of items) {
    const qty = Math.floor(Number(it.qty));
    if (!(qty > 0)) continue;
    const prev = wanted.get(it.productId);
    if (prev) prev.qty += qty;
    else wanted.set(it.productId, { qty, name: it.name });
  }
  if (!wanted.size) return { ok: true };

  // Only the products that track stock need a write; the rest are left alone (no row locks on them).
  const ids = [...wanted.keys()];
  const tracked = await tx<{ id: string; name: string }[]>`
    select id, name from products where store_id = ${storeId} and id = any(${ids}::uuid[]) and stock is not null
    order by id`;

  for (const p of tracked) {
    const w = wanted.get(p.id)!;
    const [row] = await tx<{ stock: number }[]>`
      update products set stock = stock - ${w.qty}
      where id = ${p.id} and store_id = ${storeId} and stock is not null and stock >= ${w.qty}
      returning stock`;
    if (row) continue;
    // Not enough left (or tracking was just switched off by the merchant: then there is no limit).
    const [cur] = await tx<{ stock: number | null }[]>`select stock from products where id = ${p.id} and store_id = ${storeId}`;
    if (!cur || cur.stock === null) continue;
    return { ok: false, productName: p.name || w.name, left: Math.max(0, cur.stock) };
  }
  return { ok: true };
}
