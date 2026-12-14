// Owned by the notifications feature. Called by the order API after an order is saved. Must never throw.
import type { Order, Store } from "@/lib/db";

export async function notifyNewOrder(store: Store, order: Pick<Order, "id" | "ref" | "customer_name" | "phone" | "governorate" | "total" | "items" | "payment_method">): Promise<void> {
  void store; void order; // implemented by the notifications feature
}
