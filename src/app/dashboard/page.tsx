import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { requireStore } from "@/lib/auth";
import { sql, type Order } from "@/lib/db";
import { iqd, ORDER_STATUS } from "@/lib/iraq";

export default async function Overview({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { store } = await requireStore();
  const { welcome } = await searchParams;
  const base = process.env.APP_URL ?? "";
  const link = `${base}/s/${store.slug}`;

  const [{ products }] = await sql<{ products: number }[]>`
    select count(*)::int as products from products where store_id = ${store.id}`;
  const [m] = await sql<{ orders: number; sales: number; fresh: number }[]>`
    select count(*)::int as orders,
           coalesce(sum(total) filter (where status <> 'cancelled'), 0)::int as sales,
           count(*) filter (where status = 'new')::int as fresh
    from orders where store_id = ${store.id} and created_at >= date_trunc('month', now())`;
  const recent = await sql<Order[]>`
    select * from orders where store_id = ${store.id} order by created_at desc limit 5`;
  const [{ any_order }] = await sql<{ any_order: boolean }[]>`
    select exists(select 1 from orders where store_id = ${store.id}) as any_order`;

  const steps = [
    { done: products > 0, title: "ضيف أول منتج", body: "صورة وسعر ومقاسات. يكفي منتج واحد حتى يشتغل المتجر.", href: "/dashboard/products/new", cta: "ضيف منتج" },
    { done: !!store.logo_image_id, title: "ارفع شعارك واختار شكل المتجر", body: "الشعار واللون والقالب يخلّون المتجر يشبه بيجك.", href: "/dashboard/settings", cta: "افتح الإعدادات" },
    { done: any_order, title: "حط الرابط بالبايو واستلم أول طلب", body: "انسخ رابط متجرك من فوق وحطه بالبايو مالتك.", href: `/s/${store.slug}`, cta: "شوف متجرك" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-3xl font-bold">{welcome ? `متجرك جاهز، ${store.name}` : `هلا، ${store.name}`}</h1>
        <p className="mt-1 text-muted">{welcome ? "ضيف أول منتج وانسخ الرابط للبايو." : "هذا ملخص متجرك لهذا الشهر."}</p>
      </div>

      {/* Store link: the thing they came for */}
      <section className="panel p-5 md:p-6 flex flex-col md:flex-row md:items-center gap-4 justify-between">
        <div className="min-w-0">
          <h2 className="text-sm text-muted font-normal" style={{ fontFamily: "var(--font-sans)" }}>رابط متجرك للبايو</h2>
          <p className="display text-lg md:text-xl font-semibold truncate" dir="ltr">
            {link.replace(/^https?:\/\//, "")}
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <CopyButton text={link} label="انسخ الرابط" done="انتسخ الرابط" className="btn btn-sm btn-primary" />
          <Link href={`/s/${store.slug}`} target="_blank" className="btn btn-sm btn-quiet">
            افتح
          </Link>
        </div>
      </section>

      {doneCount < steps.length && (
        <section className="panel p-5 md:p-6" aria-labelledby="setup">
          <div className="flex items-center justify-between gap-4">
            <h2 id="setup" className="text-xl font-semibold">جهّز متجرك</h2>
            <span className="text-sm text-muted">
              {doneCount} من {steps.length}
            </span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-line overflow-hidden" aria-hidden>
            <div className="h-full bg-bayo rounded-full" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
          </div>
          <ol className="mt-5 grid gap-4">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-4 items-start">
                <span
                  className={`mt-0.5 w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm font-bold ${
                    s.done ? "bg-ok text-white" : "ring-1 ring-line bg-surface"
                  }`}
                  aria-hidden
                >
                  {s.done ? "✓" : i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <h3 className={`font-semibold ${s.done ? "text-muted line-through decoration-1" : ""}`}>{s.title}</h3>
                  {!s.done && <p className="text-sm text-muted">{s.body}</p>}
                </div>
                {!s.done && (
                  <Link href={s.href} className="btn btn-sm btn-quiet shrink-0">
                    {s.cta}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-label="أرقام هذا الشهر" className="grid grid-cols-3 gap-3">
        {[
          { label: "طلبات جديدة", value: String(m.fresh) },
          { label: "طلبات هذا الشهر", value: String(m.orders) },
          { label: "مبيعات هذا الشهر", value: iqd(m.sales) },
        ].map((s) => (
          <div key={s.label} className="panel p-4 md:p-5">
            <div className="text-sm text-muted">{s.label}</div>
            <div className="display mt-1 text-xl md:text-3xl font-bold">{s.value}</div>
          </div>
        ))}
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">آخر الطلبات</h2>
          {recent.length > 0 && (
            <Link href="/dashboard/orders" className="text-bayo font-medium">
              كل الطلبات
            </Link>
          )}
        </div>
        {recent.length === 0 ? (
          <p className="mt-4 panel p-6 text-muted">
            ما وصلك طلب بعد. أول ما زبون يطلب من متجرك، الطلب يطلع هنا ويوصلك على الواتساب.
          </p>
        ) : (
          <ul className="mt-4 panel divide-y divide-line">
            {recent.map((o) => (
              <li key={o.id}>
                <Link href={`/dashboard/orders#${o.ref}`} className="flex items-center gap-4 p-4 hover:bg-paper/60">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{o.customer_name}</div>
                    <div className="text-sm text-muted">
                      {o.governorate}، {o.items.reduce((a, i) => a + i.qty, 0)} قطعة
                    </div>
                  </div>
                  <span className="chip">{ORDER_STATUS[o.status]}</span>
                  <span className="tag tag-flat text-sm">{iqd(o.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
