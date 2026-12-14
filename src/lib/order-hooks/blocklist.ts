// Owned by the fake-orders feature. Called by the order API before anything is saved.
import { sql } from "@/lib/db";

/** True when this store blocked this phone (e.g. after a fake order). */
export async function isBlocked(storeId: string, phone: string): Promise<boolean> {
  const [row] = await sql`select 1 from blocked_phones where store_id = ${storeId} and phone = ${phone}`;
  return !!row;
}
