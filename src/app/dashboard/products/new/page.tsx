import type { Metadata } from "next";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ProductForm } from "../ProductForm";
import { PageHeader } from "../../_ui/kit";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.meta.newProduct };
}

export default async function NewProduct() {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const t = m.dashboard.products;
  const cats = await sql<{ category: string }[]>`
    select distinct category from products where store_id = ${store.id} and category <> ''`;
  return (
    <div className="max-w-2xl">
      <PageHeader title={t.newTitle} back={{ href: "/dashboard/products", label: t.back }} className="mb-6" />
      <ProductForm categories={cats.map((c) => c.category)} aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)} />
    </div>
  );
}
