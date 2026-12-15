"use server";

import { revalidatePath } from "next/cache";
import { requireStore } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { isStatus } from "./filters";

// Every action starts with requireStore() and scopes every read/write by store.id:
// ids from another store simply match nothing.

const MAX_BULK = 200;

const text = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

const refresh = () => revalidatePath("/dashboard", "layout");

/** One order's status (the picker on each card). */
export async function setStatus(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!isUuid(id) || !isStatus(status)) return;
  await sql`update orders set status = ${status} where id = ${id} and store_id = ${store.id}`;
  refresh();
}

/** Selected orders → one status. Returns how many changed so the bar can say so. */
export async function bulkSetStatus(ids: string[], status: string): Promise<{ ok: string } | { error: string }> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const t = m.merchant.orderTools.select;
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter(isUuid).map((s) => s.toLowerCase()))].slice(0, MAX_BULK);
  if (!list.length || !isStatus(status)) return { error: t.bulkError };
  // Only rows whose status really changes: the timeline trigger logs one event per change.
  const rows = await sql`
    update orders set status = ${status}
    where store_id = ${store.id} and id = any(${list}::uuid[]) and status <> ${status}
    returning id`;
  refresh();
  return { ok: f(t.bulkDone, { n: rows.length }) };
}

async function block(storeId: string, phone: string, reason: string) {
  await sql`
    insert into blocked_phones (store_id, phone, reason) values (${storeId}, ${phone}, ${reason})
    on conflict (store_id, phone) do update set reason = excluded.reason`;
}

/** "طلب وهمي": flag + cancel, and block the number too when asked. */
export async function markFake(form: FormData) {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  const [o] = await sql<{ phone: string; ref: string }[]>`
    update orders set flagged = true, status = 'cancelled'
    where id = ${id} and store_id = ${store.id}
    returning phone, ref`;
  if (!o) return;
  if (form.get("block") === "on") {
    const reason = text(form.get("reason"), 200) || f(m.merchant.orderTools.fake.defaultReason, { ref: o.ref });
    await block(store.id, o.phone, reason);
  }
  refresh();
}

/** Undo the fake flag (the status stays as it is; change it with the picker). */
export async function unflagOrder(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  await sql`update orders set flagged = false where id = ${id} and store_id = ${store.id}`;
  refresh();
}

/** Block the phone of one of this store's orders (the phone is read from the order, never from the browser). */
export async function blockOrderPhone(form: FormData) {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  const [o] = await sql<{ phone: string; ref: string; flagged: boolean }[]>`
    select phone, ref, flagged from orders where id = ${id} and store_id = ${store.id}`;
  if (!o) return;
  const reason = text(form.get("reason"), 200) || (o.flagged ? f(m.merchant.orderTools.fake.defaultReason, { ref: o.ref }) : `#${o.ref}`);
  await block(store.id, o.phone, reason);
  refresh();
}

export async function unblockPhone(form: FormData) {
  const { store } = await requireStore();
  const phone = normalizeIraqiPhone(String(form.get("phone") ?? ""));
  if (!phone) return;
  await sql`delete from blocked_phones where store_id = ${store.id} and phone = ${phone}`;
  refresh();
}

/**
 * Transfer orders: "تأكيد الاستلام" (paid), "رفض" (failed; the order itself stays as it is) or back to pending.
 * Only for this store's orders paid by transfer; the receipt stays attached so the decision can be checked later.
 */
export async function setTransferPayment(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  const to = String(form.get("to") ?? "");
  if (!isUuid(id) || !(to === "paid" || to === "failed" || to === "pending")) return;
  await sql`
    update orders set payment_status = ${to}
    where id = ${id} and store_id = ${store.id} and payment_method = 'transfer' and payment_status <> ${to}`;
  refresh();
}

/**
 * Hand one order to a courier ("" = nobody). A new/confirmed order goes on the road ("shipped") with it.
 * Only this store's active couriers can be picked; delivered/cancelled orders keep their courier as it is.
 */
export async function assignCourier(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  const courier = String(form.get("courier") ?? "");
  if (!isUuid(id)) return;
  if (!courier) {
    await sql`update orders set courier_id = null where id = ${id} and store_id = ${store.id} and status in ('new', 'confirmed', 'shipped')`;
  } else {
    if (!isUuid(courier)) return;
    await sql`
      update orders set courier_id = c.id,
        status = case when orders.status in ('new', 'confirmed') then 'shipped' else orders.status end
      from couriers c
      where c.id = ${courier} and c.store_id = ${store.id} and c.active
        and orders.id = ${id} and orders.store_id = ${store.id} and orders.status in ('new', 'confirmed', 'shipped')`;
  }
  refresh();
}

/** Selected orders → one courier. Delivered and cancelled orders are skipped. */
export async function bulkAssignCourier(ids: string[], courierId: string): Promise<{ ok: string } | { error: string }> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const t = m.merchant.couriers.bulk;
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter(isUuid).map((s) => s.toLowerCase()))].slice(0, MAX_BULK);
  if (!list.length || !isUuid(courierId)) return { error: t.error };
  const rows = await sql`
    update orders set courier_id = c.id,
      status = case when orders.status in ('new', 'confirmed') then 'shipped' else orders.status end
    from couriers c
    where c.id = ${courierId} and c.store_id = ${store.id} and c.active
      and orders.store_id = ${store.id} and orders.id = any(${list}::uuid[]) and orders.status in ('new', 'confirmed', 'shipped')
    returning orders.id`;
  refresh();
  return { ok: f(t.done, { n: rows.length }) };
}
