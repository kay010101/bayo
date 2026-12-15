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
      <Link href="/dashboard/products" className="inline-flex items-center gap-1 min-h-11 -ms-1 pe-2 text-muted hover:text-ink">
        {/* Points back toward where reading starts: left in English, right in RTL. */}
        <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        {t.back}
      </Link>
      <h1 className="mb-6 text-3xl font-bold [overflow-wrap:anywhere]">{product.name}</h1>
      <ProductForm product={product} categories={cats.map((c) => c.category)} aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)} />
      <form action={deleteProduct} className="mt-10 border-t border-line pt-6">
        <input type="hidden" name="id" value={product.id} />
        <p className="text-sm text-muted mb-3">{t.deleteNote}</p>
        <button className="btn btn-sm max-sm:min-h-11 text-bad ring-1 ring-bad/40 hover:bg-bad hover:text-white dark:hover:text-paper">{t.deleteButton}</button>
      </form>
    </div>
  );
}
