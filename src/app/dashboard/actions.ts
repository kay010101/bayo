"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { encryptSecret, requireStore } from "@/lib/auth";
import { sql, type ProductOption } from "@/lib/db";
import { GOVERNORATES, normalizeIraqiPhone } from "@/lib/iraq";

export type ActionState = { ok?: string; error?: string; field?: string } | undefined;

const toInt = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
const idList = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s));

// ---------------- Products ----------------
export async function saveProduct(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const price = toInt(form.get("price"));
  const compareRaw = String(form.get("compare_price") ?? "").trim();
  const compare = compareRaw ? toInt(compareRaw) : null;
  const category = String(form.get("category") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const images = idList(form.get("images"));
  const is_visible = form.get("is_visible") === "on";
  let options: ProductOption[] = [];
  try {
    options = (JSON.parse(String(form.get("options") ?? "[]")) as ProductOption[])
      .map((o) => ({ name: String(o.name).trim(), values: o.values.map((v) => String(v).trim()).filter(Boolean) }))
      .filter((o) => o.name && o.values.length);
  } catch {
    options = [];
  }

  if (!name) return { error: "اكتب اسم المنتج", field: "name" };
  if (!Number.isFinite(price) || price <= 0) return { error: "اكتب السعر بالدينار، مثلاً 25000", field: "price" };
  if (compare !== null && (!Number.isFinite(compare) || compare <= price))
    return { error: "السعر قبل الخصم لازم يكون أكبر من السعر الحالي، أو اتركه فارغ", field: "compare_price" };
  if (!images.length) return { error: "ضيف صورة وحدة على الأقل. المنتج بلا صورة ما ينطلب", field: "images" };

  const owned = await sql`select id from images where store_id = ${store.id} and id = any(${images}::uuid[])`;
  if (owned.length !== images.length) return { error: "صورة وحدة ما تخص متجرك. ارفعها من جديد", field: "images" };

  if (id) {
    await sql`
      update products set name = ${name}, price = ${price}, compare_price = ${compare}, category = ${category},
        description = ${description}, images = ${images}::uuid[], options = ${sql.json(options)}, is_visible = ${is_visible}
      where id = ${id} and store_id = ${store.id}`;
  } else {
    await sql`
      insert into products (store_id, name, price, compare_price, category, description, images, options, is_visible, sort)
      values (${store.id}, ${name}, ${price}, ${compare}, ${category}, ${description}, ${images}::uuid[],
              ${sql.json(options)}, ${is_visible},
              (select coalesce(max(sort), 0) + 1 from products where store_id = ${store.id}))`;
  }
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  redirect("/dashboard/products?saved=1");
}

export async function toggleProduct(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id"));
  await sql`update products set is_visible = not is_visible where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard/products");
  revalidatePath(`/s/${store.slug}`, "layout");
}

export async function deleteProduct(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id"));
  await sql`delete from products where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/products?deleted=1");
}

// ---------------- Orders ----------------
export async function setOrderStatus(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  if (!["new", "confirmed", "shipped", "delivered", "cancelled"].includes(status)) return;
  await sql`update orders set status = ${status} where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard", "layout");
}

// ---------------- Settings ----------------
export async function saveStoreInfo(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireStore();
  const name = String(form.get("name") ?? "").trim();
  const tagline = String(form.get("tagline") ?? "").trim().slice(0, 120);
  const instagram = String(form.get("instagram") ?? "").trim().replace(/^@/, "").slice(0, 40);
  const whatsapp = normalizeIraqiPhone(String(form.get("whatsapp") ?? ""));
  const logo = idList(form.get("logo"))[0] ?? null;
  if (name.length < 2) return { error: "اكتب اسم المتجر", field: "name" };
  if (!whatsapp) return { error: "رقم الواتساب لازم يكون عراقي، مثل 0770 123 4567", field: "whatsapp" };
  await sql`update stores set name = ${name}, tagline = ${tagline}, instagram = ${instagram}, whatsapp = ${whatsapp},
    logo_image_id = ${logo} where id = ${store.id}`;
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: "انحفظت معلومات المتجر" };
}

export async function saveAppearance(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireStore();
  const theme = String(form.get("theme"));
  const accent = String(form.get("accent"));
  if (!["soft", "boutique", "night"].includes(theme)) return { error: "اختار قالب" };
  if (!/^#[0-9a-f]{6}$/i.test(accent)) return { error: "اختار لون صحيح" };
  await sql`update stores set theme = ${theme}, accent = ${accent} where id = ${store.id}`;
  revalidatePath(`/s/${store.slug}`, "layout");
  revalidatePath("/dashboard/settings");
  return { ok: "انحفظ شكل المتجر" };
}

export async function saveDelivery(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireStore();
  for (const g of GOVERNORATES) {
    const fee = toInt(form.get(`fee:${g}`));
    const enabled = form.get(`on:${g}`) === "on";
    if (!Number.isFinite(fee) || fee < 0) return { error: `أجرة التوصيل لـ ${g} لازم تكون رقم` };
    await sql`
      insert into delivery_zones (store_id, governorate, fee, enabled) values (${store.id}, ${g}, ${fee}, ${enabled})
      on conflict (store_id, governorate) do update set fee = excluded.fee, enabled = excluded.enabled`;
  }
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: "انحفظت أجور التوصيل" };
}

export async function savePayments(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireStore();
  const cod = form.get("cod_enabled") === "on";
  const wayl = form.get("wayl_enabled") === "on";
  const env = form.get("wayl_env") === "live" ? "live" : "test";
  const token = String(form.get("wayl_token") ?? "").trim();
  if (!cod && !wayl) return { error: "خلّي طريقة دفع وحدة على الأقل شغّالة" };
  if (wayl && !token && !store.wayl_token_enc) return { error: "حتى يشتغل الدفع الإلكتروني، الصق توكن Wayl", field: "wayl_token" };
  const enc = token ? encryptSecret(token) : store.wayl_token_enc;
  await sql`update stores set cod_enabled = ${cod}, wayl_enabled = ${wayl}, wayl_env = ${env}, wayl_token_enc = ${enc}
    where id = ${store.id}`;
  revalidatePath("/dashboard/settings");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: "انحفظت طرق الدفع" };
}
