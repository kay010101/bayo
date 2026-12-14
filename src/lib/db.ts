import postgres from "postgres";

declare global {
  // eslint-disable-next-line no-var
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
  id: string;
  slug: string;
  name: string;
  tagline: string;
  logo_image_id: string | null;
  cover_image_id: string | null;
  theme: "soft" | "boutique" | "night";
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
  created_at: Date;
};

export type ProductOption = { name: string; values: string[] };

export type Product = {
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
  payment_method: "cod" | "wayl";
  payment_status: "unpaid" | "pending" | "paid" | "failed";
  status: "new" | "confirmed" | "shipped" | "delivered" | "cancelled";
  wayl_url: string | null;
  created_at: Date;
};

export async function getStoreBySlug(slug: string) {
  const rows = await sql<Store[]>`select * from stores where slug = ${slug} limit 1`;
  return rows[0] ?? null;
}

export async function getStoreById(id: string) {
  const rows = await sql<Store[]>`select * from stores where id = ${id} limit 1`;
  return rows[0] ?? null;
}
