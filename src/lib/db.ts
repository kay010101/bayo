import type { ThemeKey } from "./store-design";
import postgres from "postgres";

declare global {
  var __bayoSql: ReturnType<typeof postgres> | undefined;
}

export const sql =
  globalThis.__bayoSql ??
  postgres(process.env.DATABASE_URL!, {
    max: 5,
    prepare: false,
    idle_timeout: 20,
    ssl: process.env.DATABASE_URL?.includes("localhost") ? false : "require",
  });

if (process.env.NODE_ENV !== "production") globalThis.__bayoSql = sql;

export type Store = {
  /** Pro: suggestions strip on product page and cart. */
  upsell_enabled?: boolean;
  /** Pro: merchant's own domain (see src/lib/store-url). */
  custom_domain?: string | null;
  domain_status?: "pending_dns" | "verifying" | "active" | "error" | null;
  domain_checked_at?: Date | null;
  domain_error?: string | null;
  id: string;
  slug: string;
  name: string;
  tagline: string;
  logo_image_id: string | null;
  cover_image_id: string | null;
  theme: ThemeKey;
  /** Raw jsonb; always read through parseDesign() from @/lib/store-design. */
  design: unknown;
  accent: string;
  whatsapp: string;
  instagram: string;
  cod_enabled: boolean;
  wayl_enabled: boolean;
  wayl_env: "test" | "live";
  wayl_token_enc: string | null;
  wayl_webhook_secret: string;
  plan: string;
  trial_ends_at: Date;
  status: "active" | "suspended";
  suspended_reason: string;
  plan_ends_at: Date | null;
  admin_note: string;
  languages: string[];
  default_lang: string;
  allow_dark: boolean;
  telegram_chat_id: string | null;
  telegram_link_code: string | null;
  transfer_enabled: boolean;
  transfer_accounts: TransferAccount[];
  meta_pixel_id: string;
  tiktok_pixel_id: string;
  onboarded: boolean;
  created_at: Date;
};

export type TransferAccount = { kind: "zaincash" | "fib" | "qi" | "asiahawala" | "bank"; name: string; number: string };

export type ProductOption = { name: string; values: string[] };

export type Product = {
  /** What the merchant paid; never shown to customers. Snapshotted into orders.costs on insert. */
  cost_price?: number | null;
  id: string;
  store_id: string;
  name: string;
  description: string;
  price: number;
  compare_price: number | null;
  category: string;
  options: ProductOption[];
  images: string[];
  is_visible: boolean;
  sort: number;
  stock: number | null;
  is_draft: boolean;
  created_at: Date;
};

export type OrderItem = {
  productId: string;
  name: string;
  price: number;
  qty: number;
  choices: Record<string, string>;
  image: string | null;
};

export type Order = {
  /** Applied automatic offers [{id, kind, label, amount, params}]. */
  offers?: unknown;
  /** product id → unit cost at order time (merchant-only). */
  costs?: unknown;
  /** First-touch traffic source of the ordering tab. */
  source?: string | null;
  id: string;
  store_id: string;
  ref: string;
  customer_name: string;
  phone: string;
  governorate: string;
  address: string;
  note: string;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: "cod" | "wayl" | "transfer";
  payment_status: "unpaid" | "pending" | "paid" | "failed";
  status: "new" | "confirmed" | "shipped" | "delivered" | "cancelled";
  wayl_url: string | null;
  discount: number;
  coupon_code: string | null;
  flagged: boolean;
  landmark: string;
  receipt_image_id: string | null;
  courier_id: string | null;
  cash_collected: boolean;
  created_at: Date;
};

/** Strict UUID check. Use before putting an id from the browser into a uuid column (a bad cast is a 500). */
export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Postgres int4 upper bound; prices, fees and totals are stored as int. */
export const INT_MAX = 2_147_483_647;

export async function getStoreBySlug(slug: string) {
  if (!slug || slug.length > 64) return null;
  const rows = await sql<Store[]>`select * from stores where slug = ${slug} limit 1`;
  return rows[0] ?? null;
}

export async function getStoreById(id: string) {
  if (!isUuid(id)) return null;
  const rows = await sql<Store[]>`select * from stores where id = ${id} limit 1`;
  return rows[0] ?? null;
}
