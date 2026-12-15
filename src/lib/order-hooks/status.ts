// Owned by the orders feature: reading the database's refusals when an order's status changes.

export type StockShort = { name: string; left: number };

/** Statuses an order can move forward through with one tap: new → confirmed → shipped → delivered. */
export const NEXT_STATUS: Record<string, "confirmed" | "shipped" | "delivered" | undefined> = {
  new: "confirmed",
  confirmed: "shipped",
  shipped: "delivered",
};

/**
 * The orders_restock trigger (db/schema.sql) refuses to un-cancel an order when a tracked product no longer has
 * enough stock: SQLSTATE 'BYSTK', DETAIL = {"name": "...", "left": n}. The whole UPDATE is rolled back with it
 * (status, stock, coupon use and timeline), so nothing is half-done. Returns null for any other error.
 */
export function stockShortage(err: unknown): StockShort | null {
  if (typeof err !== "object" || err === null || (err as { code?: unknown }).code !== "BYSTK") return null;
  try {
    const d = JSON.parse(String((err as { detail?: unknown }).detail ?? "")) as { name?: unknown; left?: unknown };
    return { name: String(d.name ?? ""), left: Math.max(0, Math.floor(Number(d.left)) || 0) };
  } catch {
    return { name: "", left: 0 };
  }
}
