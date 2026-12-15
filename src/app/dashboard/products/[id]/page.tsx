import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Product } from "@/lib/db";
import { ProductForm } from "../ProductForm";
import { PageHeader } from "../../_ui/kit";
import { DeleteProduct } from "./DeleteProduct";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.meta.editProduct };
}

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, role } = await requireStore();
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
      {/* Deleting is the owner's (deleteProduct checks it too); staff can hide a product instead. */}
      {role === "owner" && <DeleteProduct id={product.id} name={product.name} />}
    </div>
  );
}
