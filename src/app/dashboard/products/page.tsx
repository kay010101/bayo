import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { f, money, num } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Product } from "@/lib/db";
import { toggleProduct } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.meta.products };
}

export default async function Products({ searchParams }: { searchParams: Promise<{ saved?: string; deleted?: string }> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.products;
  const sp = await searchParams;
  const products = await sql<Product[]>`
    select * from products where store_id = ${store.id} order by sort desc, created_at desc`;
  const base = process.env.APP_URL ?? "";
  // The "How much?" reply goes to the store's customers, so it is written in the store's language, not the merchant's UI language.
  const replyLocale = isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
  const replyTemplate = messagesFor(replyLocale).dashboard.products.reply;

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t.title}</h1>
          <p className="text-muted">
            {products.length
              ? f(products.length === 1 ? t.count.one : t.count.other, { n: num(products.length, locale) })
              : t.none}
          </p>
        </div>
        <Link href="/dashboard/products/new" className="btn btn-primary shrink-0">
          {t.add}
        </Link>
      </div>

      {(sp.saved || sp.deleted) && (
        <p role="status" className="mt-6 rounded-[12px] bg-ok/10 text-ok px-4 py-3 font-medium">
          {sp.saved ? t.saved : t.deleted}
        </p>
      )}

      {products.length === 0 ? (
        <div className="mt-8 panel p-8 md:p-12 text-center">
          <span className="tag text-lg">{money(25000, locale)}</span>
          <h2 className="mt-5 text-2xl font-bold">{t.emptyTitle}</h2>
          <p className="mt-2 text-muted max-w-md mx-auto">{t.emptyBody}</p>
          <Link href="/dashboard/products/new" className="btn btn-primary mt-6">
            {t.emptyCta}
          </Link>
        </div>
      ) : (
        <ul className="mt-8 grid gap-3">
          {products.map((p) => {
            const url = `${base}/s/${store.slug}/p/${p.id}`;
            const reply = f(replyTemplate, { name: p.name, price: money(p.price, replyLocale), url });
            return (
              <li key={p.id} className="panel p-3 md:p-4 flex items-center gap-4">
                <Link href={`/dashboard/products/${p.id}`} className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/img/${p.images[0]}`} alt="" className="w-16 h-16 md:w-20 md:h-20 rounded-[12px] object-cover bg-paper" />
                </Link>
                <div className="flex-1 min-w-0">
                  <Link href={`/dashboard/products/${p.id}`} className="font-semibold hover:text-bayo line-clamp-1">
                    {p.name}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="tag tag-flat text-sm">{money(p.price, locale)}</span>
                    {p.category && <span className="chip">{p.category}</span>}
                    {!p.is_visible && <span className="chip bg-bad/10 text-bad">{t.hidden}</span>}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                  <CopyButton text={reply} label={t.replyLabel} done={t.replyCopied} />
                  <form action={toggleProduct}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="btn btn-sm btn-quiet w-full">{p.is_visible ? t.hide : t.show}</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
