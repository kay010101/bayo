import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStore } from "@/lib/auth";
import { sql, type Product } from "@/lib/db";
import { deleteProduct } from "../../actions";
import { ProductForm } from "../ProductForm";

export const metadata = { title: "تعديل منتج" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await requireStore();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [product] = await sql<Product[]>`select * from products where id = ${id} and store_id = ${store.id}`;
  if (!product) notFound();
  const cats = await sql<{ category: string }[]>`
    select distinct category from products where store_id = ${store.id} and category <> ''`;

  return (
    <div className="max-w-2xl">
      <Link href="/dashboard/products" className="text-muted hover:text-ink">المنتجات</Link>
      <h1 className="mt-1 mb-6 text-3xl font-bold">{product.name}</h1>
      <ProductForm product={product} categories={cats.map((c) => c.category)} />
      <form action={deleteProduct} className="mt-10 border-t border-line pt-6">
        <input type="hidden" name="id" value={product.id} />
        <p className="text-sm text-muted mb-3">الحذف ما يرجع. الطلبات القديمة تبقى محفوظة.</p>
        <button className="btn btn-sm text-bad ring-1 ring-bad/40 hover:bg-bad hover:text-white">احذف المنتج</button>
      </form>
    </div>
  );
}
