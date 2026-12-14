import Link from "next/link";
import { requireStore } from "@/lib/auth";
import { sql, type Order } from "@/lib/db";
import { displayPhone, iqd, ORDER_STATUS, PAYMENT_STATUS } from "@/lib/iraq";
import { setOrderStatus } from "../actions";

export const metadata = { title: "الطلبات" };

const FILTERS = [
  { key: "", label: "الكل" },
  { key: "new", label: "جديد" },
  { key: "confirmed", label: "تم التأكيد" },
  { key: "shipped", label: "بالطريق" },
  { key: "delivered", label: "وصل" },
  { key: "cancelled", label: "ملغي" },
];

const fmt = new Intl.DateTimeFormat("ar-IQ", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad" });

export default async function Orders({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { store } = await requireStore();
  const { s = "" } = await searchParams;
  const status = FILTERS.some((f) => f.key === s) ? s : "";
  const orders = status
    ? await sql<Order[]>`select * from orders where store_id = ${store.id} and status = ${status} order by created_at desc limit 200`
    : await sql<Order[]>`select * from orders where store_id = ${store.id} order by created_at desc limit 200`;

  return (
    <div>
      <h1 className="text-3xl font-bold">الطلبات</h1>
      <nav aria-label="فلترة الطلبات" className="mt-5 flex gap-2 overflow-x-auto pb-1 -mx-5 px-5 md:mx-0 md:px-0">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key ? `/dashboard/orders?s=${f.key}` : "/dashboard/orders"}
            aria-current={status === f.key ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 h-10 grid place-items-center text-sm font-medium ${
              status === f.key ? "bg-ink text-paper" : "bg-surface ring-1 ring-line"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <p className="mt-8 panel p-8 text-muted">
          {status
            ? "ماكو طلبات بهالحالة."
            : "ما وصلك طلب بعد. انسخ رابط متجرك من الرئيسية وحطه بالبايو، وأول طلب يطلع هنا."}
        </p>
      ) : (
        <ul className="mt-6 grid gap-4">
          {orders.map((o) => {
            const wa = `https://wa.me/${o.phone}?text=${encodeURIComponent(
              `هلا ${o.customer_name}، وصلنا طلبك رقم ${o.ref} من ${store.name} بمجموع ${iqd(o.total)}. نأكد وياك قبل الإرسال.`,
            )}`;
            return (
              <li key={o.id} id={o.ref} className="panel p-5 scroll-mt-24">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold">{o.customer_name}</h2>
                      <span className="text-sm text-muted" dir="ltr">#{o.ref}</span>
                    </div>
                    <p className="text-sm text-muted">{fmt.format(new Date(o.created_at))}</p>
                  </div>
                  <span className="tag text-base">{iqd(o.total)}</span>
                </div>

                <ul className="mt-4 grid gap-2">
                  {o.items.map((it, i) => (
                    <li key={i} className="flex items-center gap-3 text-sm">
                      {it.image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/img/${it.image}`} alt="" className="w-10 h-10 rounded-[8px] object-cover" />
                      )}
                      <span className="flex-1">
                        {it.name}
                        {Object.values(it.choices).length > 0 && (
                          <span className="text-muted"> ({Object.values(it.choices).join("، ")})</span>
                        )}
                      </span>
                      <span className="text-muted">× {it.qty}</span>
                    </li>
                  ))}
                </ul>

                <dl className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                  <div className="flex gap-2"><dt className="text-muted">الهاتف:</dt><dd dir="ltr">{displayPhone(o.phone)}</dd></div>
                  <div className="flex gap-2"><dt className="text-muted">العنوان:</dt><dd>{o.governorate}، {o.address}</dd></div>
                  <div className="flex gap-2"><dt className="text-muted">الدفع:</dt><dd>{o.payment_method === "wayl" ? `إلكتروني، ${PAYMENT_STATUS[o.payment_status]}` : "عند الاستلام"}</dd></div>
                  <div className="flex gap-2"><dt className="text-muted">التوصيل:</dt><dd>{iqd(o.delivery_fee)}</dd></div>
                  {o.note && <div className="flex gap-2 sm:col-span-2"><dt className="text-muted">ملاحظة:</dt><dd>{o.note}</dd></div>}
                </dl>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <form action={setOrderStatus} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={o.id} />
                    <label className="sr-only" htmlFor={`st-${o.id}`}>حالة الطلب</label>
                    <select id={`st-${o.id}`} name="status" defaultValue={o.status} className="input min-h-10 py-1 w-auto">
                      {Object.entries(ORDER_STATUS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                    <button className="btn btn-sm btn-quiet">حدّث الحالة</button>
                  </form>
                  <a href={wa} target="_blank" rel="noopener" className="btn btn-sm bg-[#1f9d55] text-white hover:bg-[#178246] ms-auto">
                    راسل الزبون
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
