"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { latinDigits } from "@/i18n/format";
import { checkIqd, parseIqd } from "@/lib/money";
import { getI18n } from "@/i18n/server";
import { normalizeCouponCode } from "@/lib/order-hooks/coupons";

export type CouponState = { ok?: string; error?: string; field?: string; at?: number } | undefined;

// Owner only: a coupon is money off every order, so staff can't create, edit, pause or delete them.
// Every action starts with requireOwner() and scopes every read/write by store.id,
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

/** "" → no expiry; a valid YYYY-MM-DD from today on → end of that day in Baghdad; anything else → NaN. */
function parseExpiry(v: FormDataEntryValue | null): string | null | number {
  const raw = String(v ?? "").trim();
  if (!raw) return null;
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(`${raw}T00:00:00Z`));
  if (!ok || raw < baghdadToday() || raw > "2100-01-01") return NaN;
  // Valid through the whole chosen day, Baghdad time.
  return `${raw}T23:59:59.999+03:00`;
}

/** Optional usage limit: "" → unlimited (null), 1..MAX_USES → n, anything else → NaN. */
function parseMaxUses(v: FormDataEntryValue | null) {
  const n = optInt(v);
  if (n == null) return null;
  return Number.isNaN(n) || n < 1 || n > MAX_USES ? NaN : n;
}

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";

export async function createCoupon(_: CouponState, form: FormData): Promise<CouponState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const e = m.dashboard.coupons.errors;

  const code = normalizeCouponCode(String(form.get("code") ?? ""));
  if (!CODE_RE.test(code)) return { error: e.code, field: "code" };

  const kind = String(form.get("kind") ?? "");
  if (kind !== "percent" && kind !== "fixed") return { error: e.kind, field: "kind" };

  const ce = m.dashboard.couponEdit;
  const moneyError = (v: ReturnType<typeof checkIqd>, invalid: string) =>
    v === "tooSmall" ? ce.moneyTooSmall : v === "tooBig" ? ce.moneyTooBig : invalid;

  // Percent: a plain 1–100. Fixed amount and minimum order: dinar amounts as merchants type them ("5 الف", "5,000").
  let value: number;
  if (kind === "percent") {
    const p = optInt(form.get("value"));
    if (p == null || Number.isNaN(p) || p < 1 || p > 100) return { error: e.percent, field: "value" };
    value = p;
  } else {
    const amount = parseIqd(String(form.get("value") ?? ""));
    const bad = checkIqd(amount, { max: MAX_AMOUNT });
    if (bad) return { error: moneyError(bad, e.fixed), field: "value" };
    value = amount!;
  }

  const minRaw = String(form.get("min_subtotal") ?? "").trim();
  let min = 0;
  if (minRaw) {
    const amount = parseIqd(minRaw);
    const bad = checkIqd(amount, { allowZero: true, max: MAX_AMOUNT });
    if (bad) return { error: moneyError(bad, e.min), field: "min_subtotal" };
    min = amount!;
  }

  const maxUses = parseMaxUses(form.get("max_uses"));
  if (Number.isNaN(maxUses)) return { error: e.maxUses, field: "max_uses" };

  const expiresAt = parseExpiry(form.get("expires"));
  if (typeof expiresAt === "number") return { error: e.expiry, field: "expires" };

  const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from coupons where store_id = ${store.id}`;
  if (count >= MAX_COUPONS) return { error: e.tooMany };

  try {
    await sql`
      insert into coupons (store_id, code, kind, value, min_subtotal, max_uses, expires_at)
      values (${store.id}, ${code}, ${kind}, ${value}, ${min}, ${maxUses}, ${expiresAt})`;
  } catch (err) {
    if (isUniqueViolation(err)) return { error: e.codeTaken, field: "code" };
    throw err;
  }
  revalidatePath("/dashboard/coupons");
  return { ok: m.dashboard.coupons.created, at: Date.now() };
}

/**
 * Change a coupon's usage limit and end date (code, kind and value stay as published).
 * Lowering the limit to the uses already made simply ends the coupon; an empty field means "no limit" / "no end date".
 */
export async function updateCoupon(_: CouponState, form: FormData): Promise<CouponState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const e = m.dashboard.coupons.errors;
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return { error: m.dashboard.couponEdit.notFound };

  const maxUses = parseMaxUses(form.get("max_uses"));
  if (Number.isNaN(maxUses)) return { error: e.maxUses, field: "max_uses" };
  const expiresAt = parseExpiry(form.get("expires"));
  if (typeof expiresAt === "number") return { error: e.expiry, field: "expires" };

  const rows = await sql`
    update coupons set max_uses = ${maxUses}, expires_at = ${expiresAt}
    where id = ${id} and store_id = ${store.id}
    returning id`;
  if (!rows.length) return { error: m.dashboard.couponEdit.notFound };
  revalidatePath("/dashboard/coupons");
  return { ok: m.dashboard.couponEdit.saved, at: Date.now() };
}

export async function setCouponActive(form: FormData) {
  const { store } = await requireOwner();
  const id = String(form.get("id") ?? "");
  const active = form.get("active") === "1";
  if (!isUuid(id)) return;
  await sql`update coupons set active = ${active} where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard/coupons");
}

export async function deleteCoupon(form: FormData) {
  const { store } = await requireOwner();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  // Orders keep their own coupon_code and discount, so deleting a coupon never changes past orders.
  await sql`delete from coupons where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard/coupons");
}
