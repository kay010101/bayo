import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { f, money, num } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Product } from "@/lib/db";
import { adjustStock, toggleProduct } from "../actions";
import { logout } from "../../(auth)/actions";
import { Drafts } from "./bulk/Drafts";

/** At or below this count a product shows the "low" badge (same threshold as the storefront). */
const LOW_STOCK = 3;

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.meta.products };
}

export default async function Products({ searchParams }: { searchParams: Promise<{ saved?: string; deleted?: string; owner_only?: string; drafts?: string }> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.products;
  const s = m.dashboard.stock;
  const sp = await searchParams;
  const all = await sql<Product[]>`
    select * from products where store_id = ${store.id} order by sort desc, created_at desc`;
  // Bulk-upload drafts are finished in their own list at the top; they never count as store products.
  const drafts = all.filter((p) => p.is_draft);
  const products = all.filter((p) => !p.is_draft);
  const createdN = Number(sp.drafts);
  const created =
    Number.isInteger(createdN) && createdN > 0 && drafts.length > 0
      ? f(createdN === 1 ? m.dashboard.bulk.drafts.created.one : m.dashboard.bulk.drafts.created.other, { n: num(createdN, locale) })
      : undefined;
  const base = process.env.APP_URL ?? "";
  // The "How much?" reply goes to the store's customers, so it is written in the store's language, not the merchant's UI language.
  const replyLocale = isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
  const replyTemplate = messagesFor(replyLocale).dashboard.products.reply;
  const [{ pendingReviews }] = await sql<{ pendingReviews: number }[]>`
    select count(*)::int as "pendingReviews" from reviews where store_id = ${store.id} and status = 'pending'`;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold">{t.title}</h1>
          <p className="text-muted">
            {products.length
              ? f(products.length === 1 ? t.count.one : t.count.other, { n: num(products.length, locale) })
              : t.none}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link href="/dashboard/reviews" className="btn btn-quiet">
            {pendingReviews > 0 ? f(m.dashboard.reviews.linkPending, { n: num(pendingReviews, locale) }) : m.dashboard.reviews.link}
          </Link>
          <Link href="/dashboard/products/bulk" className="btn btn-ghost">
            {m.dashboard.bulk.open}
          </Link>
          <Link href="/dashboard/products/new" className="btn btn-primary">
            {t.add}
          </Link>
        </div>
      </div>

      {/* Staff sent here from an owner-only page (settings, team, billing). On phones logging out lives in settings, so it is offered here too. */}
      {sp.owner_only && (
        <div role="status" className="mt-6 rounded-[12px] bg-[#ebe6ff] text-[#2c1499] dark:bg-[#231a4d] dark:text-[#d6ccff] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="font-medium">{m.dashboard.team.ownerOnly}</p>
          <form action={logout} className="md:hidden">
            <button className="btn btn-sm btn-quiet min-h-11">{m.dashboard.shell.logout}</button>
          </form>
        </div>
      )}

      {(sp.saved || sp.deleted) && (
        <p role="status" className="mt-6 rounded-[12px] bg-ok/10 text-ok px-4 py-3 font-medium">
          {sp.saved ? t.saved : t.deleted}
        </p>
      )}

      {drafts.length > 0 && (
        <Drafts
          drafts={drafts.map((d) => ({ id: d.id, image: d.images[0] ?? null, name: d.name, price: d.price }))}
          created={created}
        />
      )}

      {products.length === 0 && drafts.length === 0 ? (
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
              // Phones: photo and details on top, the two actions as an even row under them (side buttons squeezed the name).
              <li key={p.id} className="panel p-3 md:p-4 grid gap-3 sm:flex sm:items-center sm:gap-4">
                <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                  <Link href={`/dashboard/products/${p.id}`} className="shrink-0 rounded-[12px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/img/${p.images[0]}`}
                      alt=""
                      className={`w-16 h-16 md:w-20 md:h-20 rounded-[12px] object-cover bg-paper ${p.is_visible ? "" : "opacity-50"}`}
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <Link href={`/dashboard/products/${p.id}`} className="font-semibold leading-snug hover:text-bayo line-clamp-2 sm:line-clamp-1">
                      {p.name}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="tag tag-flat text-sm">{money(p.price, locale)}</span>
                      {p.category && <span className="chip max-w-full truncate">{p.category}</span>}
                      {!p.is_visible && <span className="chip bg-bad/10 text-bad">{t.hidden}</span>}
                      {p.stock !== null && p.stock <= 0 && <span className="chip bg-bad/10 text-bad">{s.soldOut}</span>}
                      {p.stock !== null && p.stock > 0 && p.stock <= LOW_STOCK && <span className="chip bg-tag text-on-tag">{s.low}</span>}
                    </div>
                    {p.stock !== null && (
                      // Quick count fix after a sale in the shop or a new delivery; full edit is in the product form.
                      <div className="mt-2 inline-flex items-center rounded-full border border-line bg-surface">
                        <form action={adjustStock} className="contents">
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="delta" value="-1" />
                          <button
                            className="w-11 h-11 sm:w-9 sm:h-9 grid place-items-center rounded-full text-lg hover:bg-chip disabled:opacity-40"
                            disabled={p.stock <= 0}
                            aria-label={f(s.less, { name: p.name })}
                          >
                            −
                          </button>
                        </form>
                        <span className="min-w-16 px-1 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                          {f(s.left, { n: num(p.stock, locale) })}
                        </span>
                        <form action={adjustStock} className="contents">
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="delta" value="1" />
                          <button
                            className="w-11 h-11 sm:w-9 sm:h-9 grid place-items-center rounded-full text-lg hover:bg-chip disabled:opacity-40"
                            disabled={p.stock >= 100_000}
                            aria-label={f(s.more, { name: p.name })}
                          >
                            +
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                  <CopyButton text={reply} label={t.replyLabel} done={t.replyCopied} className="btn btn-sm btn-quiet max-sm:min-h-11 max-sm:px-3" />
                  <form action={toggleProduct} className="grid">
                    <input type="hidden" name="id" value={p.id} />
                    <button className="btn btn-sm btn-quiet max-sm:min-h-11 max-sm:px-3">{p.is_visible ? t.hide : t.show}</button>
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
