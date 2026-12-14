"use server";

import { revalidatePath } from "next/cache";
import { requireStore } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { latinDigits } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { normalizeCouponCode } from "@/lib/order-hooks/coupons";

export type CouponState = { ok?: string; error?: string; field?: string; at?: number } | undefined;

// Every action starts with requireStore() and scopes every read/write by store.id,
// so a coupon id from another store simply matches nothing.

const MAX_COUPONS = 200;
const MAX_AMOUNT = 100_000_000; // IQD, same ceiling as product prices
const MAX_USES = 1_000_000;
/** Letters (any script) and digits, plus - and _ inside; 3 to 40 chars. */
const CODE_RE = /^[\p{L}\p{N}](?:[\p{L}\p{N}_-]{1,38})[\p{L}\p{N}]$/u;

/** "" → null (not given), a clean whole number → n, anything else → NaN. */
function optInt(v: FormDataEntryValue | null) {
  const s = latinDigits(String(v ?? "")).replace(/[\s,٬،]/g, "");
  if (!s) return null;
  if (!/^\d{1,10}$/.test(s)) return NaN;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : NaN;
}

/** Today in Baghdad as YYYY-MM-DD (Iraq is UTC+3 all year). */
const baghdadToday = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";

export async function createCoupon(_: CouponState, form: FormData): Promise<CouponState> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const e = m.dashboard.coupons.errors;

  const code = normalizeCouponCode(String(form.get("code") ?? ""));
  if (!CODE_RE.test(code)) return { error: e.code, field: "code" };

  const kind = String(form.get("kind") ?? "");
  if (kind !== "percent" && kind !== "fixed") return { error: e.kind, field: "kind" };

  const value = optInt(form.get("value"));
  if (kind === "percent" && (value == null || Number.isNaN(value) || value < 1 || value > 100)) return { error: e.percent, field: "value" };
  if (kind === "fixed" && (value == null || Number.isNaN(value) || value < 1 || value > MAX_AMOUNT)) return { error: e.fixed, field: "value" };

  const min = optInt(form.get("min_subtotal"));
  if (Number.isNaN(min) || (min != null && min > MAX_AMOUNT)) return { error: e.min, field: "min_subtotal" };

  const maxUses = optInt(form.get("max_uses"));
  if (Number.isNaN(maxUses) || (maxUses != null && (maxUses < 1 || maxUses > MAX_USES))) return { error: e.maxUses, field: "max_uses" };

  const expiryRaw = String(form.get("expires") ?? "").trim();
  let expiresAt: string | null = null;
  if (expiryRaw) {
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(expiryRaw) && !Number.isNaN(Date.parse(`${expiryRaw}T00:00:00Z`));
    if (!ok || expiryRaw < baghdadToday() || expiryRaw > "2100-01-01") return { error: e.expiry, field: "expires" };
    // Valid through the whole chosen day, Baghdad time.
    expiresAt = `${expiryRaw}T23:59:59.999+03:00`;
  }

  const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from coupons where store_id = ${store.id}`;
  if (count >= MAX_COUPONS) return { error: e.tooMany };

  try {
    await sql`
      insert into coupons (store_id, code, kind, value, min_subtotal, max_uses, expires_at)
      values (${store.id}, ${code}, ${kind}, ${value!}, ${min ?? 0}, ${maxUses}, ${expiresAt})`;
  } catch (err) {
    if (isUniqueViolation(err)) return { error: e.codeTaken, field: "code" };
    throw err;
  }
  revalidatePath("/dashboard/coupons");
  return { ok: m.dashboard.coupons.created, at: Date.now() };
}

export async function setCouponActive(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  const active = form.get("active") === "1";
  if (!isUuid(id)) return;
  await sql`update coupons set active = ${active} where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard/coupons");
}

export async function deleteCoupon(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  // Orders keep their own coupon_code and discount, so deleting a coupon never changes past orders.
  await sql`delete from coupons where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard/coupons");
}
