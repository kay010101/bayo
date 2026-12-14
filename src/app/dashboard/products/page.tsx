import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { requireStore } from "@/lib/auth";
import { sql, type Product } from "@/lib/db";
import { iqd } from "@/lib/iraq";
import { toggleProduct } from "../actions";

export const metadata = { title: "المنتجات" };

export default async function Products({ searchParams }: { searchParams: Promise<{ saved?: string; deleted?: string }> }) {
  const { store } = await requireStore();
  const sp = await searchParams;
  const products = await sql<Product[]>`
    select * from products where store_id = ${store.id} order by sort desc, created_at desc`;
  const base = process.env.APP_URL ?? "";

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">المنتجات</h1>
          <p className="text-muted">{products.length ? `${products.length} منتج بمتجرك` : "متجرك فارغ لحد الآن"}</p>
        </div>
        <Link href="/dashboard/products/new" className="btn btn-primary">
          ضيف منتج
        </Link>
      </div>

      {(sp.saved || sp.deleted) && (
        <p role="status" className="mt-6 rounded-[12px] bg-ok/10 text-ok px-4 py-3 font-medium">
          {sp.saved ? "انحفظ المنتج، وصار يطلع بمتجرك." : "انحذف المنتج."}
        </p>
      )}

      {products.length === 0 ? (
        <div className="mt-8 panel p-8 md:p-12 text-center">
          <span className="tag text-lg">25,000 د.ع</span>
          <h2 className="mt-5 text-2xl font-bold">ضيف أول منتج</h2>
          <p className="mt-2 text-muted max-w-md mx-auto">
            صوّر المنتج من موبايلك، اكتب السعر والمقاسات، وخلص. يطلع بمتجرك مباشرة.
          </p>
          <Link href="/dashboard/products/new" className="btn btn-primary mt-6">
            ضيف أول منتج
          </Link>
        </div>
      ) : (
        <ul className="mt-8 grid gap-3">
          {products.map((p) => {
            const url = `${base}/s/${store.slug}/p/${p.id}`;
            const reply = `هلا بيك 🌹 سعر ${p.name} ${iqd(p.price)}. تكدر تشوف المقاسات وتطلب مباشرة من هنا:\n${url}`;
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
                    <span className="tag tag-flat text-sm">{iqd(p.price)}</span>
                    {p.category && <span className="chip">{p.category}</span>}
                    {!p.is_visible && <span className="chip bg-bad/10 text-bad">مخفي</span>}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                  <CopyButton text={reply} label="رد «بكم؟»" done="انتسخ الرد" />
                  <form action={toggleProduct}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="btn btn-sm btn-quiet w-full">{p.is_visible ? "إخفاء" : "إظهار"}</button>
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
