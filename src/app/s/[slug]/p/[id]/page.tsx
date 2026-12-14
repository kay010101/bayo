import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { money } from "@/i18n/format";
import { sql, type Product } from "@/lib/db";
import { loadStore, storeI18n } from "../../store";
import { ProductBuy } from "./ProductBuy";

type P = { params: Promise<{ slug: string; id: string }> };

async function load(slug: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const store = await loadStore(slug);
  if (!store) return null;
  const [product] = await sql<Product[]>`select * from products where id = ${id} and store_id = ${store.id} and is_visible`;
  return product ? { store, product } : null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug, id } = await params;
  const data = await load(slug, id);
  if (!data) return {};
  const { locale } = await storeI18n(data.store);
  const price = money(data.product.price, locale);
  const description = data.product.description ? `${price} · ${data.product.description.slice(0, 150)}` : price;
  return {
    title: data.product.name,
    description,
    openGraph: { title: data.product.name, description, images: [`/img/${data.product.images[0]}`] },
  };
}

export default async function ProductPage({ params }: P) {
  const { slug, id } = await params;
  const data = await load(slug, id);
  if (!data) notFound();
  const { store, product } = data;
  const { m, dir } = await storeI18n(store);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
      <Link href={`/s/${slug}`} className="sf-muted text-sm inline-flex items-center gap-1.5 hover:underline underline-offset-4">
        {/* Points back toward the start edge: right in Arabic/Kurdish, left in English. */}
        <svg viewBox="0 0 24 24" aria-hidden className={`w-4 h-4 ${dir === "rtl" ? "-scale-x-100" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
        {m.store.product.back}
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
