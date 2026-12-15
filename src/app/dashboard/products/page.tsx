import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { count, f, money, num } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Product } from "@/lib/db";
import { adjustStock, toggleProduct } from "../actions";
import { logout } from "../../(auth)/actions";
import { Drafts } from "./bulk/Drafts";
import { SubmitButton } from "@/components/FormBits";
import { Badge, EmptyState, Icon, Notice, PageHeader } from "../_ui/kit";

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
      <PageHeader
        title={t.title}
        sub={
          <span className="tabular-nums">
            {products.length
              ? count(products.length, m.dashboard.productsExtra.count, locale)
              : drafts.length
                ? count(drafts.length, m.dashboard.productsExtra.onlyDrafts, locale)
                : t.none}
          </span>
        }
        actions={
          <>
            <Link href="/dashboard/reviews" className="btn btn-sm btn-quiet">
              <Icon name="star" />
              {pendingReviews > 0 ? f(m.dashboard.reviews.linkPending, { n: num(pendingReviews, locale) }) : m.dashboard.reviews.link}
            </Link>
            <Link href="/dashboard/products/bulk" className="btn btn-sm btn-quiet">
              <Icon name="photos" />
              {m.dashboard.bulk.open}
            </Link>
            <Link href="/dashboard/products/new" className="btn btn-sm btn-primary max-sm:basis-full">
              <Icon name="plus" />
              {t.add}
            </Link>
          </>
        }
      />

      {/* Staff sent here from an owner-only page (settings, team, billing). On phones logging out lives in settings, so it is offered here too. */}
      {sp.owner_only && (
        <Notice tone="info" className="mt-6 justify-between">
          <p>{m.dashboard.team.ownerOnly}</p>
          <form action={logout} className="md:hidden">
            <button className="btn btn-sm btn-quiet min-h-11">{m.dashboard.shell.logout}</button>
          </form>
        </Notice>
      )}

      {(sp.saved || sp.deleted) && (
        <Notice className="mt-6">{sp.saved ? t.saved : t.deleted}</Notice>
      )}

      {drafts.length > 0 && (
        <Drafts
          drafts={drafts.map((d) => ({ id: d.id, image: d.images[0] ?? null, name: d.name, price: d.price }))}
          created={created}
        />
      )}

      {products.length === 0 && drafts.length === 0 ? (
        <EmptyState
          icon="bag"
          title={t.emptyTitle}
          className="mt-6"
          action={
            <Link href="/dashboard/products/new" className="btn btn-primary">
              <Icon name="plus" />
              {t.emptyCta}
            </Link>
          }
        >
          {t.emptyBody}
        </EmptyState>
      ) : (
        <ul className="mt-6 grid gap-3">
          {products.map((p) => {
            const url = `${base}/s/${store.slug}/p/${p.id}`;
            const reply = f(replyTemplate, { name: p.name, price: money(p.price, replyLocale), url });
            return (
              // Phones: photo and details on top, the two actions as an even row under them (side buttons squeezed the name).
              <li key={p.id} className="panel p-4 grid gap-3 sm:flex sm:items-center sm:gap-4">
                <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                  <Link href={`/dashboard/products/${p.id}`} className="shrink-0 rounded-[12px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/img/${p.images[0]}`}
                      alt=""
                      className={`w-16 h-16 md:w-20 md:h-20 rounded-[12px] object-cover bg-chip ${p.is_visible ? "" : "opacity-50"}`}
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <Link href={`/dashboard/products/${p.id}`} className="font-semibold leading-snug transition-colors duration-(--dur-fast) hover:text-bayo line-clamp-2 sm:line-clamp-1">
                      {p.name}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="tag tag-flat text-sm">{money(p.price, locale)}</span>
                      {p.category && <span className="chip max-w-full truncate">{p.category}</span>}
                      {!p.is_visible && <Badge tone="neutral">{t.hidden}</Badge>}
                      {p.stock !== null && p.stock <= 0 && <Badge tone="bad">{s.soldOut}</Badge>}
                      {p.stock !== null && p.stock > 0 && p.stock <= LOW_STOCK && <Badge tone="warn">{s.low}</Badge>}
                    </div>
                    {p.stock !== null && (
                      // Quick count fix after a sale in the shop or a new delivery; full edit is in the product form.
                      <div className="mt-2.5 inline-flex items-center rounded-full border border-line bg-surface">
                        <form action={adjustStock} className="contents">
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="delta" value="-1" />
                          <SubmitButton
                            className="w-11 h-11 sm:w-9 sm:h-9 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-chip active:scale-95 transition-colors duration-(--dur-fast) [&:disabled:not([aria-busy=true])]:opacity-40"
                            disabled={p.stock <= 0}
                            aria-label={f(s.less, { name: p.name })}
                          >
                            <Icon name="minus" className="w-4 h-4" />
                          </SubmitButton>
                        </form>
                        <span className="min-w-16 px-1 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                          {f(s.left, { n: num(p.stock, locale) })}
                        </span>
                        <form action={adjustStock} className="contents">
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="delta" value="1" />
                          <SubmitButton
                            className="w-11 h-11 sm:w-9 sm:h-9 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-chip active:scale-95 transition-colors duration-(--dur-fast) [&:disabled:not([aria-busy=true])]:opacity-40"
                            disabled={p.stock >= 100_000}
                            aria-label={f(s.more, { name: p.name })}
                          >
                            <Icon name="plus" className="w-4 h-4" />
                          </SubmitButton>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                  <CopyButton text={reply} label={t.replyLabel} done={t.replyCopied} className="btn btn-sm btn-quiet whitespace-nowrap max-sm:min-h-11 max-sm:px-2" />
                  <form action={toggleProduct} className="grid">
                    <input type="hidden" name="id" value={p.id} />
                    <SubmitButton className="btn btn-sm btn-quiet max-sm:min-h-11 max-sm:px-3">{p.is_visible ? t.hide : t.show}</SubmitButton>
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
