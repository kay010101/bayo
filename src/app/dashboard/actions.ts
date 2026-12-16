"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { encryptSecret, requireOwner, requireStore } from "@/lib/auth";
import { isUuid, sql, type ProductOption, type TransferAccount } from "@/lib/db";
import { GOVERNORATES, normalizeIraqiPhone } from "@/lib/iraq";
import { isLocale, LOCALES } from "@/i18n/config";
import { f, latinDigits, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { readPrice } from "./products/price";

export type ActionState = { ok?: string; error?: string; field?: string } | undefined;

// Every action below starts with requireStore() and scopes every read/write by store.id,
// so ids from another store simply match nothing (and are reported as missing where it matters).

/** Highest price / fee a merchant can enter (IQD). Keeps order totals well inside Postgres int4. */
const MAX_PRICE = 100_000_000;
const MAX_FEE = 1_000_000;
const MAX_IMAGES = 10;
/** Highest stock count per product. */
const MAX_STOCK = 100_000;

/** Unique, well-formed UUIDs in order. */
const idList = (v: FormDataEntryValue | null) => [
  ...new Set(
    String(v ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(isUuid),
  ),
];
/** Trim, drop control characters (Postgres rejects NUL) and cap length. */
const text = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

/** Options from the product form: at most 5 options x 30 values, short strings, no duplicates. */
function parseOptions(raw: FormDataEntryValue | null): ProductOption[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(raw ?? "[]"));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: ProductOption[] = [];
  const seen = new Set<string>();
  for (const o of parsed.slice(0, 5)) {
    if (!o || typeof o !== "object") continue;
    const name = text(String((o as { name?: unknown }).name ?? ""), 40);
    const rawValues = (o as { values?: unknown }).values;
    if (!name || seen.has(name) || !Array.isArray(rawValues)) continue;
    const values = [...new Set(rawValues.map((v) => text(String(v ?? ""), 40)).filter(Boolean))].slice(0, 30);
    if (!values.length) continue;
    seen.add(name);
    out.push({ name, values });
  }
  return out;
}

// ---------------- Products ----------------
export async function saveProduct(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const e = m.merchant.errors;
  const rawId = String(form.get("id") ?? "").trim();
  if (rawId && !isUuid(rawId)) return { error: e.productMissing };
  const id = rawId || null;
  const name = text(form.get("name"), 120);
  // Money goes through the shared parser: "15 الف" is 15,000, and a bare "15" is refused with a hint, never saved as 15 IQD.
  const priceRead = readPrice(form.get("price"), m.dashboard.priceInput, locale, { max: MAX_PRICE });
  const compareRead = readPrice(form.get("compare_price"), m.dashboard.priceInput, locale, { max: MAX_PRICE });
  // Cost price (profit report): optional, never shown to customers; 0 is allowed (a free gift). A form without the
  // field leaves the saved cost alone.
  const hasCost = form.has("cost_price");
  const costRead = readPrice(form.get("cost_price"), m.dashboard.priceInput, locale, { max: MAX_PRICE, allowZero: true });
  const category = text(form.get("category"), 40);
  const description = text(form.get("description"), 4000);
  const images = idList(form.get("images"));
  const is_visible = form.get("is_visible") === "on";
  const options = parseOptions(form.get("options"));
  // Stock: tracked only when the toggle is on and a number was typed (blank = not tracked). Arabic/Kurdish digits are fine.
  const stockRaw = latinDigits(String(form.get("stock") ?? "")).replace(/[\s,،٬]/g, "");
  const tracking = form.get("track_stock") === "on" && stockRaw !== "";
  const stock = tracking ? (/^\d{1,6}$/.test(stockRaw) ? Number(stockRaw) : NaN) : null;

  if (!name) return { error: e.productName, field: "name" };
  if (stock !== null && (!Number.isSafeInteger(stock) || stock < 0 || stock > MAX_STOCK))
    return { error: f(m.merchant.stock.invalid, { max: num(MAX_STOCK, locale) }), field: "stock" };
  if (priceRead.empty) return { error: e.productPrice, field: "price" };
  if (priceRead.error !== undefined) return { error: priceRead.error, field: "price" };
  const price = priceRead.value;
  if (compareRead.error !== undefined) return { error: compareRead.error, field: "compare_price" };
  const compare = compareRead.value;
  if (compare !== null && compare <= price) return { error: e.comparePrice, field: "compare_price" };
  if (hasCost && costRead.error !== undefined) return { error: costRead.error, field: "cost_price" };
  const cost = hasCost ? costRead.value : null;
  if (!images.length) return { error: e.productImages, field: "images" };
  if (images.length > MAX_IMAGES) return { error: e.tooManyImages, field: "images" };

  const owned = await sql`select id from images where store_id = ${store.id} and id = any(${images}::uuid[])`;
  if (owned.length !== images.length) return { error: e.imageNotYours, field: "images" };

  if (id) {
    // A bulk-upload draft that now has a name, price and photo (checked above) is published: it leaves the
    // drafts list and goes live. Both right-hand sides read the row as it was before this update.
    const updated = await sql`
      update products set name = ${name}, price = ${price}, compare_price = ${compare}, category = ${category},
        description = ${description}, images = ${images}::uuid[], options = ${sql.json(options)},
        is_visible = (${is_visible}::boolean or is_draft), is_draft = false,
        stock = ${stock}, cost_price = case when ${hasCost} then ${cost}::int else cost_price end
      where id = ${id} and store_id = ${store.id}
      returning id`;
    if (!updated.length) return { error: e.productMissing };
  } else {
    await sql`
      insert into products (store_id, name, price, compare_price, category, description, images, options, is_visible, stock, cost_price, sort)
      values (${store.id}, ${name}, ${price}, ${compare}, ${category}, ${description}, ${images}::uuid[],
              ${sql.json(options)}, ${is_visible}, ${stock}, ${cost},
              (select coalesce(max(sort), 0) + 1 from products where store_id = ${store.id}))`;
  }
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  redirect("/dashboard/products?saved=1");
}

export async function toggleProduct(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  await sql`update products set is_visible = not is_visible where id = ${id} and store_id = ${store.id} and not is_draft`;
  revalidatePath("/dashboard/products");
  revalidatePath(`/s/${store.slug}`, "layout");
}

/** Quick +1 / -1 from the product list. Only for products that track stock; stays inside 0..MAX_STOCK. */
export async function adjustStock(form: FormData) {
  const { store } = await requireStore();
  const id = String(form.get("id") ?? "");
  const delta = form.get("delta") === "-1" ? -1 : form.get("delta") === "1" ? 1 : 0;
  if (!isUuid(id) || !delta) return;
  await sql`
    update products set stock = greatest(0, least(${MAX_STOCK}, stock + ${delta}))
    where id = ${id} and store_id = ${store.id} and stock is not null`;
  revalidatePath("/dashboard/products");
  revalidatePath(`/s/${store.slug}`, "layout");
}

/** Owner only: staff can edit products but not remove them (the form hides the button for them too). */
export async function deleteProduct(form: FormData) {
  const { store } = await requireOwner();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) redirect("/dashboard/products");
  await sql`delete from products where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/products?deleted=1");
}

// ---------------- Settings ----------------
export async function saveStoreInfo(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const name = text(form.get("name"), 80);
  const tagline = text(form.get("tagline"), 120);
  // Instagram handles: letters, digits, dot, underscore. Anything else is dropped (it ends up in a link).
  const instagram = text(form.get("instagram"), 80)
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .split(/[/?#]/)[0]
    .replace(/[^A-Za-z0-9._]/g, "")
    .slice(0, 30);
  const whatsapp = normalizeIraqiPhone(text(form.get("whatsapp"), 40));
  const logo = idList(form.get("logo"))[0] ?? null;
  if (name.length < 2) return { error: m.merchant.errors.storeName, field: "name" };
  if (!whatsapp) return { error: m.merchant.errors.whatsapp, field: "whatsapp" };
  if (logo) {
    const [own] = await sql`select 1 from images where id = ${logo} and store_id = ${store.id}`;
    if (!own) return { error: m.merchant.errors.imageNotYours, field: "logo" };
  }
  await sql`update stores set name = ${name}, tagline = ${tagline}, instagram = ${instagram}, whatsapp = ${whatsapp},
    logo_image_id = ${logo} where id = ${store.id}`;
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: m.merchant.saved.storeInfo };
}

export async function saveDelivery(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireOwner();
  const { m, locale } = await getI18n();
  // Validate every row first, then write them together: no half-saved table.
  // Fees use the shared money parser ("5 الف" = 5,000; 0 = free delivery; 1–249 is refused as a typo).
  const rows: { g: string; fee: number; enabled: boolean }[] = [];
  for (const g of GOVERNORATES) {
    const gov = m.common.governorates[g] ?? g;
    const read = readPrice(form.get(`fee:${g}`), m.dashboard.priceInput, locale, { allowZero: true, max: MAX_FEE });
    const enabled = form.get(`on:${g}`) === "on";
    if (read.empty) return { error: f(m.merchant.errors.deliveryFee, { gov }), field: `fee:${g}` };
    if (read.error !== undefined) return { error: f(m.dashboard.priceInput.field, { label: gov, error: read.error }), field: `fee:${g}` };
    rows.push({ g, fee: read.value, enabled });
  }
  await sql.begin(async (tx) => {
    for (const r of rows)
      await tx`
        insert into delivery_zones (store_id, governorate, fee, enabled) values (${store.id}, ${r.g}, ${r.fee}, ${r.enabled})
        on conflict (store_id, governorate) do update set fee = excluded.fee, enabled = excluded.enabled`;
  });
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: m.merchant.saved.delivery };
}

const TRANSFER_KINDS: readonly TransferAccount["kind"][] = ["zaincash", "fib", "qi", "asiahawala", "bank"];
const MAX_TRANSFER_ACCOUNTS = 5;

/**
 * Transfer accounts from the payments form (parallel t_kind / t_name / t_number fields, in order).
 * Fully blank rows are skipped; a half-filled row is an error naming its number.
 * Numbers: Arabic/Kurdish digits → Latin, spaces and dashes dropped, then 4–34 Latin letters/digits (phone, card or IBAN).
 */
function parseTransferAccounts(
  form: FormData,
  e: { kind: string; name: string; number: string },
): { accounts: TransferAccount[] } | { error: string; field: string } {
  const kinds = form.getAll("t_kind").map(String);
  const names = form.getAll("t_name");
  const numbers = form.getAll("t_number");
  const accounts: TransferAccount[] = [];
  const rows = Math.min(Math.max(kinds.length, names.length, numbers.length), MAX_TRANSFER_ACCOUNTS);
  for (let i = 0; i < rows; i++) {
    const n = String(i + 1);
    const name = text(names[i] ?? null, 60);
    const number = latinDigits(text(numbers[i] ?? null, 60)).replace(/[\s\-‐-―_.]/g, "").toUpperCase();
    if (!name && !number) continue;
    const kind = TRANSFER_KINDS.find((k) => k === kinds[i]);
    if (!kind) return { error: f(e.kind, { n }), field: "t_kind" };
    if (name.length < 2) return { error: f(e.name, { n }), field: "t_name" };
    if (!/^[A-Z0-9]{4,34}$/.test(number)) return { error: f(e.number, { n }), field: "t_number" };
    accounts.push({ kind, name, number });
  }
  return { accounts };
}

export async function savePayments(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const cod = form.get("cod_enabled") === "on";
  const wayl = form.get("wayl_enabled") === "on";
  const env = form.get("wayl_env") === "live" ? "live" : "test";
  const token = text(form.get("wayl_token"), 512);
  // The transfer part is only touched when the form carries it (marker field), so an older form can't wipe the accounts.
  const hasTransfer = form.get("transfer_form") === "1";
  let transfer = store.transfer_enabled;
  let accounts = store.transfer_accounts ?? [];
  if (hasTransfer) {
    const parsed = parseTransferAccounts(form, m.merchant.transfer.errors);
    transfer = form.get("transfer_enabled") === "on";
    // While transfers are off the account rows are hidden: a half-filled row there keeps the saved list instead of an error.
    if ("error" in parsed) {
      if (transfer) return parsed;
    } else accounts = parsed.accounts;
    if (transfer && !accounts.length) return { error: m.merchant.transfer.errors.none, field: "t_name" };
  }
  if (!cod && !wayl && !transfer) return { error: m.merchant.errors.paymentMethod };
  if (wayl && !token && !store.wayl_token_enc) return { error: m.merchant.errors.waylToken, field: "wayl_token" };
  const enc = token ? encryptSecret(token) : store.wayl_token_enc;
  await sql`update stores set cod_enabled = ${cod}, wayl_enabled = ${wayl}, wayl_env = ${env}, wayl_token_enc = ${enc},
    transfer_enabled = ${transfer}, transfer_accounts = ${sql.json(accounts)}
    where id = ${store.id}`;
  revalidatePath("/dashboard/settings");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: m.merchant.saved.payments };
}

export async function saveLanguages(_: ActionState, form: FormData): Promise<ActionState> {
  const { store } = await requireOwner();
  const { m } = await getI18n();
  const picked = new Set(form.getAll("languages").map(String).filter(isLocale));
  const languages = LOCALES.filter((l) => picked.has(l));
  const defaultLang = form.get("default_lang");
  const allowDark = form.get("allow_dark") === "on";
  if (!languages.length) return { error: m.merchant.errors.languagesNone, field: "languages" };
  if (!isLocale(defaultLang) || !languages.includes(defaultLang))
    return { error: m.merchant.errors.defaultLang, field: "default_lang" };
  await sql`update stores set languages = ${languages}::text[], default_lang = ${defaultLang}, allow_dark = ${allowDark}
    where id = ${store.id}`;
  revalidatePath("/dashboard/settings");
  revalidatePath(`/s/${store.slug}`, "layout");
  return { ok: m.merchant.saved.languages };
}
