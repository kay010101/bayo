"use server";

import { requireStore } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { planFeatures } from "@/lib/plan";

/**
 * The merchant tapped "message on WhatsApp" for an abandoned cart: remember when (status "contacted"; a later order
 * from that phone then counts as recovered even if it came soon after). Owner and staff; Pro / trial only.
 */
export async function markContacted(id: string): Promise<{ ok: boolean }> {
  const { store } = await requireStore();
  if (!planFeatures(store).abandonedCarts || !isUuid(id)) return { ok: false };
  const rows = await sql`
    update checkout_drafts set contacted_at = now()
    where id = ${id} and store_id = ${store.id} and recovered_order_id is null
    returning id`;
  return { ok: rows.length > 0 };
}
