import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { f, money } from "@/i18n/format";
import { sql, type Order } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { loadStore, storeI18n } from "../../store";

type P = { params: Promise<{ slug: string; ref: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug, ref } = await params;
  const store = await loadStore(slug);
  if (!store || !/^[A-Z0-9]{6}$/.test(ref)) return {};
  const { m } = await storeI18n(store);
  return { title: f(m.store.meta.order, { ref }), robots: { index: false } };
}

export default async function OrderPage({ params }: P) {
  const { slug, ref } = await params;
  const store = await loadStore(slug);
  if (!store || !/^[A-Z0-9]{6}$/.test(ref)) notFound();
  const [order] = await sql<Order[]>`select * from orders where store_id = ${store.id} and ref = ${ref}`;
  if (!order) notFound();

  const { m, locale } = await storeI18n(store);
  const t = m.store.order;
  const w = m.store.wa;
  const sep = m.store.listSep;
  const gov = m.common.governorates[order.governorate] ?? order.governorate;
  const cur = (n: number) => money(n, locale);
  const choicesOf = (c: Record<string, string>) => Object.values(c).join(sep);

  // The message the customer sends to the store, in the language this page shows.
  const lines = order.items
    .map((i) => `• ${i.name}${Object.values(i.choices).length ? ` (${choicesOf(i.choices)})` : ""} × ${i.qty} = ${cur(i.price * i.qty)}`)
    .join("\n");
  const message = [
    f(w.title, { store: store.name }),
    f(w.ref, { ref: order.ref }),
    "",
    lines,
    "",
    f(w.subtotal, { v: cur(order.subtotal) }),
    f(w.delivery, { gov, v: cur(order.delivery_fee) }),
    f(w.total, { v: cur(order.total) }),
    order.payment_method === "wayl" ? w.payOnline : w.payCod,
    "",
    f(w.name, { v: order.customer_name }),
    f(w.phone, { v: displayPhone(order.phone) }),
    f(w.address, { gov, address: order.address }),
    order.note ? f(w.note, { v: order.note }) : "",
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n")
    .trim();
  const wa = `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(message)}`;

  const online = order.payment_method === "wayl";
  const paid = order.payment_status === "paid";

  return (
    <div className="mx-auto max-w-xl px-4 py-12 text-center">
      <div className="mx-auto w-16 h-16 rounded-full grid place-items-center text-3xl" style={{ background: "var(--accent)", color: "var(--accent-fg)" }} aria-hidden>
        ✓
      </div>
      <h1 className="sf-display mt-5 text-3xl font-bold">{online && !paid ? t.pendingTitle : t.doneTitle}</h1>
      <p className="sf-muted mt-2">
        {t.ref}{" "}
        <span dir="ltr" className="font-semibold">
          {order.ref}
        </span>
      </p>

      {online && !paid ? (
        <div className="mt-8 grid gap-3">
          <p>{t.resumeHint}</p>
          {order.wayl_url && (
            <a href={order.wayl_url} className="sf-btn w-full">
              {f(t.resumePay, { total: cur(order.total) })}
            </a>
          )}
        </div>
      ) : (
        <div className="mt-8 grid gap-3">
          <p>{online ? t.paidHint : t.codHint}</p>
          {/* WhatsApp green, dark enough for white text (5:1). */}
          <a href={wa} target="_blank" rel="noopener" className="sf-btn sf-wa w-full text-lg">
            <svg viewBox="0 0 24 24" aria-hidden className="w-5 h-5 shrink-0" fill="currentColor">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3z" />
            </svg>
            {t.sendWa}
          </a>
        </div>
      )}

      <div className="sf-card mt-10 p-5 text-start">
        <ul className="grid gap-2">
          {order.items.map((i, k) => (
            <li key={k} className="flex justify-between gap-3">
              <span>
                {i.name} {Object.values(i.choices).length > 0 && <span className="sf-muted">({choicesOf(i.choices)})</span>} × {i.qty}
              </span>
              <span className="whitespace-nowrap">{cur(i.price * i.qty)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-3 sf-muted">
            <span>{f(t.deliveryTo, { gov })}</span>
            <span className="whitespace-nowrap">{cur(order.delivery_fee)}</span>
          </li>
          <li className="flex justify-between gap-3 font-bold text-lg border-t sf-line pt-2 mt-1">
            <span>{t.total}</span>
            <span className="whitespace-nowrap">{cur(order.total)}</span>
          </li>
        </ul>
      </div>

      <Link href={`/s/${slug}`} className="sf-muted inline-block mt-8 underline underline-offset-4">
        {t.back}
      </Link>
    </div>
  );
}
