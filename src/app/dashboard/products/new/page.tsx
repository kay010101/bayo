import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ProductForm } from "../ProductForm";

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
      <Link href="/dashboard/products" className="text-muted hover:text-ink">
        {t.back}
      </Link>
      <h1 className="mt-1 mb-6 text-3xl font-bold">{t.newTitle}</h1>
      <ProductForm categories={cats.map((c) => c.category)} />
    </div>
  );
}
