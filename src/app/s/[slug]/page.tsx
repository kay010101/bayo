import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreBySlug, sql, type Product } from "@/lib/db";
import { iqd } from "@/lib/iraq";

export default async function StoreHome({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { slug } = await params;
  const { c } = await searchParams;
  const store = await getStoreBySlug(slug);
  if (!store) notFound();

  const all = await sql<Product[]>`
    select * from products where store_id = ${store.id} and is_visible order by sort desc, created_at desc`;
  const categories = [...new Set(all.map((p) => p.category).filter(Boolean))];
  const products = c ? all.filter((p) => p.category === c) : all;
  const boutique = store.theme === "boutique";

  return (
    <div className="mx-auto max-w-6xl px-4">
      <section className={`py-10 md:py-14 ${boutique ? "text-center" : ""}`}>
        <h1 className={`sf-display font-bold leading-tight ${boutique ? "text-4xl md:text-6xl" : "text-3xl md:text-5xl"}`}>{store.name}</h1>
        {store.tagline && <p className={`sf-muted mt-3 text-lg ${boutique ? "mx-auto" : ""} max-w-xl`}>{store.tagline}</p>}
      </section>

      {categories.length > 1 && (
        <nav aria-label="الأقسام" className={`flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 ${boutique ? "justify-center" : ""}`}>
          <Link href={`/s/${slug}`} className="sf-pill shrink-0" aria-pressed={!c}>
            الكل
          </Link>
          {categories.map((cat) => (
            <Link key={cat} href={`/s/${slug}?c=${encodeURIComponent(cat)}`} className="sf-pill shrink-0" aria-pressed={c === cat}>
              {cat}
            </Link>
          ))}
        </nav>
      )}

      {products.length === 0 ? (
        <p className="sf-muted py-20 text-center">المتجر يجهّز منتجاته. ارجع بعد شوية.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8">
          {products.map((p) => {
            const off = p.compare_price ? Math.round((1 - p.price / p.compare_price) * 100) : 0;
            return (
              <li key={p.id}>
                <Link href={`/s/${slug}/p/${p.id}`} className="group block">
                  <div className="sf-card relative aspect-[4/5] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/img/${p.images[0]}`}
                      alt={p.name}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    {off > 0 && (
                      <span className="absolute top-2 start-2 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: "var(--accent)", color: "var(--accent-fg)" }}>
                        خصم {off}%
                      </span>
                    )}
                  </div>
                  <h2 className="mt-3 font-medium leading-snug line-clamp-2">{p.name}</h2>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="sf-display font-bold">{iqd(p.price)}</span>
                    {p.compare_price && <s className="sf-muted text-sm">{iqd(p.compare_price)}</s>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
