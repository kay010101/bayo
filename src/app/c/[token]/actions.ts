"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid, sql } from "@/lib/db";
import { isToken, loadCourier, todayStart } from "./data";

// The courier has no account: the link token is the key. Every write checks, in the same statement,
// that the order belongs to the courier's store AND is assigned to that courier.

const WINDOW_MS = 5 * 60_000;
const TOKEN_MAX = 40; // taps per courier link per 5 minutes
const IP_MAX = 120; // taps per IP per 5 minutes (shared Wi-Fi in a shop)

// Best-effort, per server instance: enough to stop a stuck finger or a script hammering the link.
const hits = new Map<string, number[]>();
function limited(key: string, max: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return list.length > max;
}

async function clientIp() {
  const h = await headers();
  return h.get("x-nf-client-connection-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Reads token + order id, checks the rate limit and the courier. Redirects away on anything wrong. */
async function guard(form: FormData) {
  const token = String(form.get("token") ?? "");
  const id = String(form.get("id") ?? "");
  if (!isToken(token)) redirect("/");
  const back = `/c/${token}`;
  if (limited(`ip|${await clientIp()}`, IP_MAX) || limited(`t|${token}`, TOKEN_MAX)) redirect(`${back}?busy=1`);
  const courier = await loadCourier(token);
  if (!courier || !courier.active || !isUuid(id)) redirect(back);
  return { token, id, back, courier };
}

/** "وصل واستلمت": delivered, and cash collected unless the order was already paid online / by transfer. */
export async function markDelivered(form: FormData) {
  const { id, back, courier } = await guard(form);
  const [o] = await sql<{ ref: string }[]>`
    update orders set status = 'delivered', cash_collected = (payment_status <> 'paid')
    where id = ${id} and store_id = ${courier.store_id} and courier_id = ${courier.id}
      and status in ('new', 'confirmed', 'shipped')
    returning ref`;
  revalidatePath(back);
  revalidatePath("/dashboard", "layout");
  redirect(o ? `${back}?done=${encodeURIComponent(o.ref)}` : back);
}

/** A wrong tap: back on the road, cash not collected. Only for orders this courier delivered today. */
export async function undoDelivered(form: FormData) {
  const { id, back, courier } = await guard(form);
  const [o] = await sql<{ ref: string }[]>`
    update orders set status = 'shipped', cash_collected = false
    where id = ${id} and store_id = ${courier.store_id} and courier_id = ${courier.id} and status = 'delivered'
      and (select max(e.created_at) from order_events e where e.order_id = orders.id and e.status = 'delivered') >= ${todayStart()}
    returning ref`;
  revalidatePath(back);
  revalidatePath("/dashboard", "layout");
  redirect(o ? `${back}?undone=${encodeURIComponent(o.ref)}` : back);
}
