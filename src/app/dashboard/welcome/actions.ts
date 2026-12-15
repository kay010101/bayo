"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner, requireStore } from "@/lib/auth";
import { INT_MAX, isUuid, sql } from "@/lib/db";
import { latinDigits } from "@/i18n/format";
import { getI18n } from "@/i18n/server";

export type WelcomeState = { ok?: boolean; error?: string; field?: string; name?: string } | undefined;

// Same limits and parsing as saveProduct / saveAppearance in ../actions.ts (kept local: that file is shared).
const MAX_PRICE = 100_000_000;
const THEMES = ["soft", "boutique", "night"];

/** Digits only, Arabic/Kurdish digits allowed, inside Postgres int4. */
const toInt = (v: FormDataEntryValue | null) => {
  const digits = latinDigits(String(v ?? "")).replace(/[^\d]/g, "");
  if (!digits || digits.length > 10) return NaN;
  const n = Number(digits);
  return Number.isSafeInteger(n) && n <= INT_MAX ? n : NaN;
};
/** First well-formed image id from the uploader's hidden input (comma-separated), or null. */
const firstId = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .find(isUuid) ?? null;
/** Trim, drop control characters (Postgres rejects NUL) and cap length. */
const text = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

async function ownsImage(storeId: string, id: string) {
  const [own] = await sql`select 1 from images where id = ${id} and store_id = ${storeId}`;
  return !!own;
}

/** Step 1: logo (optional), theme and button colour in one save. */
export async function saveLook(_: WelcomeState, form: FormData): Promise<WelcomeState> {
  // The store's look is a setting: owner only, like the appearance form.
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const e = m.merchant.errors;
  const logo = firstId(form.get("logo"));
  const theme = String(form.get("theme") ?? "");
  const accent = String(form.get("accent") ?? "");
  if (!THEMES.includes(theme)) return { error: e.theme, field: "theme" };
  if (!/^#[0-9a-f]{6}$/i.test(accent)) return { error: e.accent, field: "accent" };
  if (logo && !(await ownsImage(store.id, logo))) return { error: e.imageNotYours, field: "logo" };
  await sql`update stores set logo_image_id = ${logo}, theme = ${theme}, accent = ${accent} where id = ${store.id}`;
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: true };
}

/** Step 2: the first product with just a name, a price and one photo. Everything else keeps saveProduct's defaults. */
export async function saveFirstProduct(_: WelcomeState, form: FormData): Promise<WelcomeState> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const e = m.merchant.errors;
  const name = text(form.get("name"), 120);
  const price = toInt(form.get("price"));
  const image = firstId(form.get("images"));

  if (!name) return { error: e.productName, field: "name" };
  if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE) return { error: e.productPrice, field: "price" };
  if (!image) return { error: e.productImages, field: "images" };
  if (!(await ownsImage(store.id, image))) return { error: e.imageNotYours, field: "images" };

  await sql`
    insert into products (store_id, name, price, images, is_visible, sort)
    values (${store.id}, ${name}, ${price}, ${[image]}::uuid[], true,
            (select coalesce(max(sort), 0) + 1 from products where store_id = ${store.id}))`;
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: true, name };
}

/** Last step (or "skip the rest"): remember the welcome was done and land on the dashboard. */
export async function finishWelcome() {
  const { store } = await requireOwner();
  await sql`update stores set onboarded = true where id = ${store.id}`;
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}
