import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreBySlug, sql, type Order } from "@/lib/db";
import { iqd } from "@/lib/iraq";

export const metadata = { title: "طلبك" };

export default async function OrderPage({ params }: { params: Promise<{ slug: string; ref: string }> }) {
  const { slug, ref } = await params;
  const store = await getStoreBySlug(slug);
  if (!store || !/^[A-Z0-9]{6}$/.test(ref)) notFound();
  const [order] = await sql<Order[]>`select * from orders where store_id = ${store.id} and ref = ${ref}`;
  if (!order) notFound();

  const lines = order.items
    .map((i) => `• ${i.name}${Object.values(i.choices).length ? ` (${Object.values(i.choices).join("، ")})` : ""} × ${i.qty} = ${iqd(i.price * i.qty)}`)
    .join("\n");
  const message = [
    `طلب جديد من متجر ${store.name} 🛍️`,
    `رقم الطلب: ${order.ref}`,
    "",
    lines,
    "",
    `المنتجات: ${iqd(order.subtotal)}`,
    `التوصيل (${order.governorate}): ${iqd(order.delivery_fee)}`,
    `المجموع: ${iqd(order.total)}`,
    order.payment_method === "wayl" ? "الدفع: إلكتروني" : "الدفع: عند الاستلام",
    "",
    `الاسم: ${order.customer_name}`,
    `الهاتف: 0${order.phone.slice(3)}`,
    `العنوان: ${order.governorate}، ${order.address}`,
    order.note ? `ملاحظة: ${order.note}` : "",
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");
  const wa = `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(message)}`;

  const online = order.payment_method === "wayl";
  const paid = order.payment_status === "paid";

  return (
    <div className="mx-auto max-w-xl px-4 py-12 text-center">
      <div className="mx-auto w-16 h-16 rounded-full grid place-items-center text-3xl" style={{ background: "var(--accent)", color: "var(--accent-fg)" }} aria-hidden>
        ✓
      </div>
      <h1 className="sf-display mt-5 text-3xl font-bold">
        {online && !paid ? "طلبك بانتظار الدفع" : "وصل طلبك"}
      </h1>
      <p className="sf-muted mt-2">
        رقم الطلب <span dir="ltr" className="font-semibold">{order.ref}</span>
      </p>

      {online && !paid ? (
        <div className="mt-8 grid gap-3">
          <p>إذا ما كملت الدفع، تكدر ترجع لصفحة الدفع من هنا.</p>
          {order.wayl_url && (
            <a href={order.wayl_url} className="sf-btn w-full">
              كمّل الدفع، {iqd(order.total)}
            </a>
          )}
        </div>
      ) : (
        <div className="mt-8 grid gap-3">
          <p>
            {online
              ? "انستلم الدفع. ابعث الطلب للمتجر على الواتساب حتى يجهّزه بسرعة."
              : "آخر خطوة: ابعث الطلب للمتجر على الواتساب حتى يأكّده وياك."}
          </p>
          <a href={wa} target="_blank" rel="noopener" className="sf-btn w-full text-lg" style={{ background: "#1f9d55", color: "#fff" }}>
            ابعث الطلب على الواتساب
          </a>
        </div>
      )}

      <div className="sf-card mt-10 p-5 text-start">
        <ul className="grid gap-2">
          {order.items.map((i, k) => (
            <li key={k} className="flex justify-between gap-3">
              <span>
                {i.name} {Object.values(i.choices).length > 0 && <span className="sf-muted">({Object.values(i.choices).join("، ")})</span>} × {i.qty}
              </span>
              <span>{iqd(i.price * i.qty)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-3 sf-muted"><span>التوصيل إلى {order.governorate}</span><span>{iqd(order.delivery_fee)}</span></li>
          <li className="flex justify-between gap-3 font-bold text-lg border-t sf-line pt-2 mt-1"><span>المجموع</span><span>{iqd(order.total)}</span></li>
        </ul>
      </div>

      <Link href={`/s/${slug}`} className="sf-muted inline-block mt-8 underline underline-offset-4">
        ارجع للمتجر
      </Link>
    </div>
  );
}
