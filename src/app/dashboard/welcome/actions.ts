"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner, requireStore } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { readPrice } from "../products/price";
import { getI18n } from "@/i18n/server";
import { isTheme } from "@/lib/store-design";
import { GOVERNORATES } from "@/lib/iraq";

export type WelcomeState = { ok?: boolean; error?: string; field?: string; name?: string } | undefined;

// Same limits and parsing as saveProduct / saveAppearance in ../actions.ts (kept local: that file is shared).
const MAX_PRICE = 100_000_000;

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

/** Sign-up fees (see the sign-up action): one governorate at the lower fee, every other one at the higher. */
const HOME_FEE = 5000;
const AWAY_FEE = 7000;

/**
 * The merchant's own governorate gets the cheapest delivery. Only while the table is still in its default shape
 * (one governorate at HOME_FEE, all others at AWAY_FEE, all on): fees the merchant already edited are left alone.
 */
async function setHomeGovernorate(storeId: string, city: string) {
  const rows = await sql<{ governorate: string; fee: number; enabled: boolean }[]>`
    select governorate, fee, enabled from delivery_zones where store_id = ${storeId}`;
  const untouched =
    rows.length === GOVERNORATES.length &&
    rows.every((r) => r.enabled && (r.fee === HOME_FEE || r.fee === AWAY_FEE)) &&
    rows.filter((r) => r.fee === HOME_FEE).length === 1;
  if (!untouched) return;
  await sql`
    update delivery_zones set fee = case when governorate = ${city} then ${HOME_FEE}::int else ${AWAY_FEE}::int end
    where store_id = ${storeId}`;
}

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
  if (!isTheme(theme)) return { error: e.theme, field: "theme" };
  if (!/^#[0-9a-f]{6}$/i.test(accent)) return { error: e.accent, field: "accent" };
  if (logo && !(await ownsImage(store.id, logo))) return { error: e.imageNotYours, field: "logo" };
  // Optional: the merchant's governorate (stored names are the Arabic keys of GOVERNORATES).
  const city = String(form.get("city") ?? "");
  const home = (GOVERNORATES as readonly string[]).includes(city) ? city : null;
  await sql`update stores set logo_image_id = ${logo}, theme = ${theme}, accent = ${accent} where id = ${store.id}`;
  if (home) await setHomeGovernorate(store.id, home);
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: true };
}

/** Step 2: the first product with just a name, a price and one photo. Everything else keeps saveProduct's defaults. */
export async function saveFirstProduct(_: WelcomeState, form: FormData): Promise<WelcomeState> {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const e = m.merchant.errors;
  const name = text(form.get("name"), 120);
  // Shared money parser: "15 الف" = 15,000; a bare "15" is refused with a hint instead of saved as 15 IQD.
  const read = readPrice(form.get("price"), m.dashboard.priceInput, locale, { max: MAX_PRICE });
  const image = firstId(form.get("images"));

  if (!name) return { error: e.productName, field: "name" };
  if (read.empty) return { error: e.productPrice, field: "price" };
  if (read.error !== undefined) return { error: read.error, field: "price" };
  const price = read.value;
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
