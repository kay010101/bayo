import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Product } from "@/lib/db";
import { deleteProduct } from "../../actions";
import { ProductForm } from "../ProductForm";
import { SubmitButton } from "@/components/FormBits";
import { Icon, PageHeader } from "../../_ui/kit";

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
      <PageHeader title={product.name} back={{ href: "/dashboard/products", label: t.back }} className="mb-6" />
      <ProductForm product={product} categories={cats.map((c) => c.category)} aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)} />
      <form action={deleteProduct} className="mt-10 rounded-[20px] ring-1 ring-bad/25 bg-bad/5 p-4 flex flex-wrap items-center justify-between gap-3">
        <input type="hidden" name="id" value={product.id} />
        <p className="text-sm flex-1 min-w-[12rem]">{t.deleteNote}</p>
        <SubmitButton className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11 text-bad">
          <Icon name="trash" />
          {t.deleteButton}
        </SubmitButton>
      </form>
    </div>
  );
}
