"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { f, latinDigits, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { INT_MAX, isUuid, sql } from "@/lib/db";
import { BULK_MAX } from "./limits";

// Bulk upload: every photo becomes a hidden draft (is_draft = true, is_visible = false) the merchant finishes
// later with a name and a price. Every query is scoped by requireStore()'s store id.

/** Same ceiling as saveProduct. */
const MAX_PRICE = 100_000_000;

export type DraftResult = { ok?: true; error?: string; field?: "name" | "price" } | undefined;

/** Same rules as saveProduct: Arabic/Kurdish digits are fine, separators are ignored. */
const toInt = (v: FormDataEntryValue | null) => {
  const digits = latinDigits(String(v ?? "")).replace(/[^\d]/g, "");
  if (!digits || digits.length > 10) return NaN;
  const n = Number(digits);
  return Number.isSafeInteger(n) && n <= INT_MAX ? n : NaN;
};
/** Trim, drop control characters (Postgres rejects NUL) and cap length, like saveProduct. */
const text = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

/** One draft per uploaded image id, in the order picked (first picked = first in the list). Redirects on success. */
export async function createDrafts(imageIds: unknown): Promise<DraftResult> {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.bulk;
  const ids = Array.isArray(imageIds)
    ? [...new Set(imageIds.filter(isUuid).map((s) => s.toLowerCase()))]
    : [];
  if (!ids.length) return { error: t.noImages };
  if (ids.length > BULK_MAX) return { error: f(t.tooMany, { max: num(BULK_MAX, locale) }) };

  const owned = await sql`select id from images where store_id = ${store.id} and id = any(${ids}::uuid[])`;
  if (owned.length !== ids.length) return { error: m.merchant.errors.imageNotYours };

  // price 0 passes the column check (price >= 0); is_draft keeps it out of the shop until a real price is set.
  // The first photo picked gets the highest sort, so the list (sort desc) keeps the order they were picked in.
  await sql`
    insert into products (store_id, name, price, images, is_visible, is_draft, sort)
    select ${store.id}, '', 0, array[t.id], false, true, (b.base + ${ids.length}::int - t.ord::int + 1)
    from unnest(${ids}::uuid[]) with ordinality as t(id, ord),
         (select coalesce(max(sort), 0) as base from products where store_id = ${store.id}) b`;

  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/products?drafts=${ids.length}#drafts`);
}

/** Inline "publish" from the drafts list: name + price, validated like saveProduct. */
export async function publishDraft(form: FormData): Promise<DraftResult> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const e = m.merchant.errors;
  const id = String(form.get("id") ?? "").trim();
  if (!isUuid(id)) return { error: e.productMissing };
  const name = text(form.get("name"), 120);
  const price = toInt(form.get("price"));
  if (!name) return { error: e.productName, field: "name" };
  if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE) return { error: e.productPrice, field: "price" };

  // The photo was checked when the draft was made; still require one so nothing goes live without it.
  const updated = await sql`
    update products set name = ${name}, price = ${price}, is_draft = false, is_visible = true
    where id = ${id} and store_id = ${store.id} and is_draft and cardinality(images) > 0
    returning id`;
  if (!updated.length) return { error: e.productMissing };

  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: true };
}

/** Deletes a draft only (published products go through the full form's delete). */
export async function deleteDraft(form: FormData): Promise<DraftResult> {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "").trim();
  if (!isUuid(id)) return { ok: true };
  await sql`delete from products where id = ${id} and store_id = ${store.id} and is_draft`;
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}
