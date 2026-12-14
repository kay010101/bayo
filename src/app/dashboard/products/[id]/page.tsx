import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Product } from "@/lib/db";
import { deleteProduct } from "../../actions";
import { ProductForm } from "../ProductForm";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.meta.editProduct };
}

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await requireStore();
  const { m } = await getI18n();
  const t = m.dashboard.products;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [product] = await sql<Product[]>`select * from products where id = ${id} and store_id = ${store.id}`;
  if (!product) notFound();
  const cats = await sql<{ category: string }[]>`
    select distinct category from products where store_id = ${store.id} and category <> ''`;

  return (
    <div className="max-w-2xl">
      <Link href="/dashboard/products" className="text-muted hover:text-ink">
        {t.back}
      </Link>
      <h1 className="mt-1 mb-6 text-3xl font-bold">{product.name}</h1>
      <ProductForm product={product} categories={cats.map((c) => c.category)} />
      <form action={deleteProduct} className="mt-10 border-t border-line pt-6">
        <input type="hidden" name="id" value={product.id} />
        <p className="text-sm text-muted mb-3">{t.deleteNote}</p>
        <button className="btn btn-sm text-bad ring-1 ring-bad/40 hover:bg-bad hover:text-white dark:hover:text-paper">{t.deleteButton}</button>
      </form>
    </div>
  );
}
