import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreBySlug, sql, type Product } from "@/lib/db";
import { ProductBuy } from "./ProductBuy";

type P = { params: Promise<{ slug: string; id: string }> };

async function load(slug: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const store = await getStoreBySlug(slug);
  if (!store) return null;
  const [product] = await sql<Product[]>`select * from products where id = ${id} and store_id = ${store.id} and is_visible`;
  return product ? { store, product } : null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug, id } = await params;
  const data = await load(slug, id);
  if (!data) return {};
  return {
    title: data.product.name,
    openGraph: { images: [`/img/${data.product.images[0]}`] },
  };
}

export default async function ProductPage({ params }: P) {
  const { slug, id } = await params;
  const data = await load(slug, id);
  if (!data) notFound();
  const { store, product } = data;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
      <Link href={`/s/${slug}`} className="sf-muted text-sm hover:underline underline-offset-4">
        كل المنتجات
      </Link>
      <ProductBuy
        slug={slug}
        storeName={store.name}
        whatsapp={store.whatsapp}
        product={{
          id: product.id,
          name: product.name,
          description: product.description,
          price: product.price,
          compare_price: product.compare_price,
          options: product.options,
          images: product.images,
        }}
      />
    </div>
  );
}
