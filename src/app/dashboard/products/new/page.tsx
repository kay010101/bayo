import Link from "next/link";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ProductForm } from "../ProductForm";

export const metadata = { title: "منتج جديد" };

export default async function NewProduct() {
  const { store } = await requireStore();
  const cats = await sql<{ category: string }[]>`
    select distinct category from products where store_id = ${store.id} and category <> ''`;
  return (
    <div className="max-w-2xl">
      <Link href="/dashboard/products" className="text-muted hover:text-ink">المنتجات</Link>
      <h1 className="mt-1 mb-6 text-3xl font-bold">منتج جديد</h1>
      <ProductForm categories={cats.map((c) => c.category)} />
    </div>
  );
}
