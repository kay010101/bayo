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
      <Link href="/dashboard/products" className="inline-flex items-center gap-1 min-h-11 -ms-1 pe-2 text-muted hover:text-ink">
        {/* Points back toward where reading starts: left in English, right in RTL. */}
        <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        {t.back}
      </Link>
      <h1 className="mb-6 text-3xl font-bold [overflow-wrap:anywhere]">{t.newTitle}</h1>
      <ProductForm categories={cats.map((c) => c.category)} aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)} />
    </div>
  );
}
