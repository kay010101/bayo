import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Order } from "@/lib/db";

export default async function Overview({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.home;
  const { welcome } = await searchParams;
  const base = process.env.APP_URL ?? "";
  const link = `${base}/s/${store.slug}`;
  const plural = (forms: { one: string; other: string }, n: number) => f(n === 1 ? forms.one : forms.other, { n: num(n, locale) });

  const [{ products }] = await sql<{ products: number }[]>`
    select count(*)::int as products from products where store_id = ${store.id}`;
  const [stats] = await sql<{ orders: number; sales: number; fresh: number }[]>`
    select count(*)::int as orders,
           coalesce(sum(total) filter (where status <> 'cancelled'), 0)::int as sales,
           count(*) filter (where status = 'new')::int as fresh
    from orders where store_id = ${store.id} and created_at >= date_trunc('month', now())`;
  const recent = await sql<Order[]>`
    select * from orders where store_id = ${store.id} order by created_at desc limit 5`;
  const [{ any_order }] = await sql<{ any_order: boolean }[]>`
    select exists(select 1 from orders where store_id = ${store.id}) as any_order`;

  const steps = [
    { key: "product", done: products > 0, ...t.setup.product, href: "/dashboard/products/new" },
    { key: "look", done: !!store.logo_image_id, ...t.setup.look, href: "/dashboard/settings" },
    { key: "firstOrder", done: any_order, ...t.setup.firstOrder, href: `/s/${store.slug}` },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-3xl font-bold">{f(welcome ? t.welcomeTitle : t.helloTitle, { name: store.name })}</h1>
        <p className="mt-1 text-muted">{welcome ? t.welcomeSub : t.helloSub}</p>
      </div>

      {/* Store link: the thing they came for */}
      <section className="panel p-5 md:p-6 flex flex-col md:flex-row md:items-center gap-4 justify-between">
        <div className="min-w-0">
          <h2 className="text-sm text-muted font-normal" style={{ fontFamily: "var(--font-sans)" }}>
            {t.linkTitle}
          </h2>
          {/* URLs read left to right; in RTL pages keep the line flush with the heading above.
              Wrap instead of truncating: the slug at the end is the part they need to see. */}
          <p className="display text-lg md:text-xl font-semibold [overflow-wrap:anywhere] rtl:text-right" dir="ltr">
            {link.replace(/^https?:\/\//, "")}
          </p>
        </div>
        {/* Phones: two equal buttons across the card; from md they sit beside the link. */}
        <div className="grid grid-cols-2 gap-2 md:flex md:shrink-0">
          <CopyButton text={link} label={t.copyLink} done={t.linkCopied} className="btn btn-sm btn-primary max-md:min-h-11" />
          <Link href={`/s/${store.slug}`} target="_blank" className="btn btn-sm btn-quiet max-md:min-h-11">
            {t.open}
          </Link>
        </div>
      </section>

      {doneCount < steps.length && (
        <section className="panel p-5 md:p-6" aria-labelledby="setup">
          <div className="flex items-center justify-between gap-4">
            <h2 id="setup" className="text-xl font-semibold">
              {t.setup.title}
            </h2>
            <span className="text-sm text-muted">
              {f(t.setup.progress, { done: num(doneCount, locale), total: num(steps.length, locale) })}
            </span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-line overflow-hidden" aria-hidden>
            <div className="h-full bg-bayo rounded-full" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
          </div>
          <ol className="mt-5 grid gap-4">
            {steps.map((s, i) => (
              <li key={s.key} className="flex gap-3 sm:gap-4 items-start">
                <span
                  className={`mt-0.5 w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm font-bold ${
                    s.done ? "bg-ok text-white dark:text-paper" : "ring-1 ring-line bg-surface"
                  }`}
                  aria-hidden
                >
                  {s.done ? "✓" : num(i + 1, locale)}
                </span>
                {/* Phones: the button goes under the text so the step keeps the full width of the card. */}
                <div className="flex-1 min-w-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="flex-1 min-w-0 pt-1 sm:pt-0">
                    <h3 className={`font-semibold leading-snug ${s.done ? "text-muted line-through decoration-1" : ""}`}>{s.title}</h3>
                    {!s.done && <p className="mt-0.5 text-sm text-muted">{s.body}</p>}
                  </div>
                  {!s.done && (
                    <Link href={s.href} className="btn btn-sm btn-quiet self-start sm:self-center shrink-0 max-sm:min-h-11">
                      {s.cta}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Phones: the two counts side by side, sales (the long money figure) across the full width under them. */}
      <section aria-label={t.stats.label} className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {[
          { label: t.stats.fresh, value: num(stats.fresh, locale), wide: false },
          { label: t.stats.orders, value: num(stats.orders, locale), wide: false },
          { label: t.stats.sales, value: money(stats.sales, locale), wide: true },
        ].map((s) => (
          <div key={s.label} className={`panel p-4 md:p-5 min-w-0 ${s.wide ? "col-span-2 md:col-span-1" : ""}`}>
            <div className="text-sm text-muted leading-snug">{s.label}</div>
            <div className="display mt-1 text-2xl md:text-3xl font-bold [overflow-wrap:anywhere]">{s.value}</div>
          </div>
        ))}
      </section>

      <section>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">{t.recent.title}</h2>
          {recent.length > 0 && (
            <Link href="/dashboard/orders" className="text-bayo font-medium shrink-0 min-h-11 inline-flex items-center px-1">
              {t.recent.all}
            </Link>
          )}
        </div>
        {recent.length === 0 ? (
          <p className="mt-4 panel p-6 text-muted leading-relaxed">{t.recent.empty}</p>
        ) : (
          <ul className="mt-4 panel divide-y divide-line overflow-hidden">
            {recent.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/dashboard/orders#${o.ref}`}
                  className="flex items-center gap-3 sm:gap-4 p-4 hover:bg-paper/60"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{o.customer_name}</div>
                    <div className="text-sm text-muted">
                      {f(t.recent.line, {
                        place: m.common.governorates[o.governorate] ?? o.governorate,
                        items: plural(t.recent.items, o.items.reduce((a, i) => a + i.qty, 0)),
                      })}
                    </div>
                  </div>
                  {/* Phones: price over status at the end, so the name keeps its room. */}
                  <div className="shrink-0 flex flex-col-reverse items-end gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                    <span className="chip">{m.common.orderStatus[o.status] ?? o.status}</span>
                    <span className="tag tag-flat text-sm">{money(o.total, locale)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
