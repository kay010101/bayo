import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { f, money } from "@/i18n/format";
import { sql, type Order } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { describeOffer, storedOffers } from "@/lib/order-hooks/offers";
import { loadStore, storeI18n } from "../../store";
import { ClockIcon, TruckIcon, WhatsAppIcon } from "../../_ui/icons";
import { TrackPurchase } from "../../_ui/pixel";
import { LiveStatus } from "./LiveStatus";
import { MyDetails } from "./MyDetails";
import { PlacedCleanup } from "./PlacedCleanup";
import { RateOrder } from "./RateOrder";
import { SendOrder } from "./SendOrder";
import { ShareOrder } from "./ShareOrder";
import { TransferBox, type TransferState } from "./TransferBox";
import { buildSteps, isFinal, Timeline, type OrderEvent } from "./Timeline";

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
  const events = await sql<OrderEvent[]>`
    select status, created_at from order_events where order_id = ${order.id} order by created_at, id`;

  const { m, locale } = await storeI18n(store);
  const t = m.store.order;
  const tr = m.store.track;
  const op = m.store.orderPage;
  const w = m.store.wa;
  const sep = m.store.listSep;
  const gov = m.common.governorates[order.governorate] ?? order.governorate;
  const cur = (n: number) => money(n, locale);
  const choicesOf = (c: Record<string, string>) => Object.values(c).join(sep);
  // Automatic offers the order got. orders.discount = item offers + coupon; free delivery is stored as delivery_fee 0
  // with the waived fee in the offer, so the delivery line shows the real fee and the offer line takes it off.
  const offers = storedOffers((order as Order & { offers?: unknown }).offers);
  const offerLabel = (o: (typeof offers)[number]) =>
    f(m.store.offers.line, { label: describeOffer(m.store.offers.labels, o, locale, true) || o.label });
  const waived = offers.reduce((a, o) => a + (o.kind === "free_delivery_over" ? o.amount : 0), 0);
  const couponOff = Math.max(0, order.discount - offers.reduce((a, o) => a + (o.kind === "free_delivery_over" ? 0 : o.amount), 0));
  const deliveryShown = order.delivery_fee + waived;

  // The WhatsApp message, in the language this page shows. Customer details are NOT put in the page:
  // anyone who guesses a ref would see them. <SendOrder> adds them only in the browser that placed the order.
  const lines = order.items
    .map((i) => `• ${i.name}${Object.values(i.choices).length ? ` (${choicesOf(i.choices)})` : ""} × ${i.qty} = ${cur(i.price * i.qty)}`)
    .join("\n");
  const head = [
    f(w.title, { store: store.name }),
    f(w.ref, { ref: order.ref }),
    "",
    lines,
    "",
    f(w.subtotal, { v: cur(order.subtotal) }),
    f(w.delivery, { gov, v: cur(deliveryShown) }),
    ...offers.map((o) => `${offerLabel(o)}: -${cur(o.amount)}`),
    ...(couponOff > 0
      ? [order.coupon_code ? f(tr.waDiscountCode, { code: order.coupon_code, v: cur(couponOff) }) : f(tr.waDiscount, { v: cur(couponOff) })]
      : []),
    f(w.total, { v: cur(order.total) }),
    order.payment_method === "wayl" ? w.payOnline : order.payment_method === "transfer" ? m.store.transfer.waPay : w.payCod,
  ].join("\n");
  // 0770 *** 4567
  const maskedPhone = displayPhone(order.phone).replace(/^(\d{4}) \d{3} (\d{4})$/, "$1 *** $2");

  const online = order.payment_method === "wayl";
  // Bank / wallet transfer: pending → (receipt uploaded) → paid by the merchant, or rejected (failed).
  const transfer = order.payment_method === "transfer";
  const transferState: TransferState =
    order.payment_status === "paid" ? "paid"
    : order.payment_status === "failed" ? "rejected"
    : order.status === "cancelled" ? "closed"
    : order.receipt_image_id ? "sent"
    : "waiting";
  const paid = order.payment_status === "paid";
  const final = isFinal(order.status);
  const cancelled = order.status === "cancelled";

  // Delivered orders can be reviewed: one review per product (an item ordered in two sizes is one product).
  // Products the store has since deleted are left out; already-reviewed ones show "thanks".
  let rate: { items: { id: string; name: string; image: string | null }[]; reviewed: string[] } | null = null;
  if (order.status === "delivered") {
    const ids = [...new Set(order.items.map((i) => i.productId).filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
    const [live, done] = ids.length
      ? await Promise.all([
          sql<{ id: string }[]>`select id from products where store_id = ${store.id} and id = any(${ids}::uuid[])`,
          sql<{ product_id: string }[]>`select product_id from reviews where order_id = ${order.id}`,
        ])
      : [[], []];
    const liveIds = new Set(live.map((r) => r.id));
    const items = ids
      .filter((id) => liveIds.has(id))
      .map((id) => {
        const i = order.items.find((x) => x.productId === id)!;
        return { id, name: i.name, image: i.image };
      });
    if (items.length) rate = { items, reviewed: done.map((r) => r.product_id) };
  }

  // One hero per moment: what happened and the single next step for the customer.
  type Hero = "cancelled" | "pending" | "confirmed" | "shipped" | "delivered" | "transfer" | "new";
  const hero: Hero =
    cancelled ? "cancelled"
    : order.status === "delivered" ? "delivered"
    : order.status === "shipped" ? "shipped"
    : order.status === "confirmed" ? "confirmed"
    : online && !paid ? "pending"
    : transfer && transferState === "waiting" ? "transfer"
    : "new";
  const heroTitle = {
    cancelled: t.cancelledTitle,
    pending: t.pendingTitle,
    confirmed: op.confirmedTitle,
    shipped: op.shippedTitle,
    delivered: op.deliveredTitle,
    transfer: t.doneTitle,
    new: t.doneTitle,
  }[hero];
  const askStore = store.whatsapp ? `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(`#${order.ref}`)}` : null;
  const sendOrder = (variant: "primary" | "outline") => (
    <SendOrder slug={slug} orderRef={order.ref} whatsapp={store.whatsapp} head={head} gov={gov} maskedPhone={maskedPhone} label={t.sendWa} variant={variant} />
  );

  return (
    <div className="mx-auto max-w-xl px-4 pt-10 pb-12 md:pt-14 text-center">
      <PlacedCleanup slug={slug} orderRef={order.ref} />
      {hero === "cancelled" ? (
        // Cancelled: no tick and no "received" — a quiet cross.
        <div className="sf-icon-well sf-bad mx-auto !w-16 !h-16" aria-hidden>
          <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 7l10 10M17 7 7 17" />
          </svg>
        </div>
      ) : hero === "pending" ? (
        // Not placed yet: a clock, not a tick.
        <div className="sf-icon-well mx-auto !w-16 !h-16" aria-hidden>
          <ClockIcon className="w-8 h-8" />
        </div>
      ) : hero === "shipped" ? (
        <div className="mx-auto w-16 h-16 rounded-full grid place-items-center" style={{ background: "var(--accent)", color: "var(--accent-fg)" }} aria-hidden>
          <TruckIcon className="w-8 h-8" />
        </div>
      ) : (
        <div className="sf-success mx-auto w-16 h-16 rounded-full grid place-items-center" style={{ background: "var(--accent)", color: "var(--accent-fg)" }} aria-hidden>
          <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path className="sf-draw" d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </div>
      )}
      <h1 className="sf-display mt-6 text-3xl font-bold leading-tight text-balance">{heroTitle}</h1>
      <p className="sf-ref sf-muted mt-4">
        {t.ref}
        <b dir="ltr">{order.ref}</b>
      </p>

      {hero === "cancelled" ? (
        <div className="mt-8 grid gap-3">
          <p className="text-pretty max-w-md mx-auto">{t.cancelledHint}</p>
          {askStore && (
            <a href={askStore} target="_blank" rel="noopener" className="sf-btn sf-btn-outline w-full">
              <WhatsAppIcon />
              {t.cancelledAsk}
            </a>
          )}
          <Link href={`/s/${slug}`} className="sf-link sf-muted inline-flex items-center justify-center min-h-11 text-sm">
            {t.cancelledBrowse}
          </Link>
        </div>
      ) : hero === "pending" ? (
        <div className="mt-8 grid gap-3">
          <p className="text-pretty">{t.resumeHint}</p>
          {order.wayl_url && (
            <a href={order.wayl_url} className="sf-btn w-full">
              {f(t.resumePay, { total: cur(order.total) })}
            </a>
          )}
        </div>
      ) : hero === "confirmed" || hero === "shipped" ? (
        // The store already has the order: no "send it on WhatsApp" here, just a way to reach them.
        <div className="mt-6 grid gap-2">
          <p className="text-pretty max-w-md mx-auto">{hero === "confirmed" ? op.confirmedHint : op.shippedHint}</p>
          {askStore && (
            <a href={askStore} target="_blank" rel="noopener" className="sf-link sf-muted inline-flex items-center justify-center gap-2 min-h-11 text-sm">
              <WhatsAppIcon className="w-4 h-4" />
              {t.cancelledAsk}
            </a>
          )}
        </div>
      ) : hero === "delivered" ? (
        <p className="mt-6 text-pretty max-w-md mx-auto">{rate ? op.deliveredHint : f(op.deliveredHintPlain, { store: store.name })}</p>
      ) : hero === "transfer" ? (
        // Transfer without a receipt: the upload below is the one main step.
        <p className="mt-6 text-pretty max-w-md mx-auto font-medium">{op.transferHint}</p>
      ) : (
        <div className="mt-8 grid gap-3">
          <p className="text-pretty max-w-md mx-auto">{online ? t.paidHint : t.codHint}</p>
          {sendOrder("primary")}
        </div>
      )}

      {/* Delivered: the review form sits right under the thanks. */}
      {rate && <RateOrder slug={slug} orderRef={order.ref} items={rate.items} reviewed={rate.reviewed} />}

      {transfer && (
        <TransferBox
          slug={slug}
          orderRef={order.ref}
          total={cur(order.total)}
          amount={String(order.total)}
          accounts={(store.transfer_accounts ?? []).map((a) => ({ kind: a.kind, name: a.name, number: a.number }))}
          state={transferState}
        />
      )}
      {hero === "transfer" && (
        <div className="mt-4 grid gap-2">
          <p className="sf-muted text-sm text-pretty">{op.waLater}</p>
          {sendOrder("outline")}
        </div>
      )}

      <Timeline
        steps={buildSteps(order.status, events, order.created_at)}
        locale={locale}
        labels={m.common.orderStatus}
        title={tr.status}
        hint={tr.hint[order.status]}
        autoUpdate={final ? null : tr.autoUpdate}
      />
      <LiveStatus active={!final} />
      {/* Ad pixels: a sale once the order is placed (Wayl: once paid). Fires only in the browser that ordered. */}
      {!(online && !paid) && order.status !== "cancelled" && (
        <TrackPurchase slug={slug} orderRef={order.ref} value={order.total} items={order.items.map((i) => ({ id: i.productId, qty: i.qty, price: i.price }))} />
      )}

      <section className="sf-card mt-6 p-5 text-start" aria-labelledby="order-sum-h">
        <h2 id="order-sum-h" className="sf-display text-lg font-bold">
          {m.store.cart.summary}
        </h2>
        <ul className="sf-rows mt-4 grid gap-2.5 text-[0.95rem]">
          {order.items.map((i, k) => (
            <li key={k} className="flex justify-between gap-3">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {i.name} {Object.values(i.choices).length > 0 && <span className="sf-muted">({choicesOf(i.choices)})</span>} <span className="sf-muted whitespace-nowrap">× {i.qty}</span>
              </span>
              <span className="whitespace-nowrap">{cur(i.price * i.qty)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-3 sf-muted">
            <span>{f(t.deliveryTo, { gov })}</span>
            <span className="whitespace-nowrap">{cur(deliveryShown)}</span>
          </li>
          {offers.map((o, k) => (
            <li key={`${o.id}-${k}`} className="flex justify-between gap-3">
              <span>{offerLabel(o)}</span>
              <span className="whitespace-nowrap">−{cur(o.amount)}</span>
            </li>
          ))}
          {couponOff > 0 && (
            <li className="flex justify-between gap-3">
              <span>
                {order.coupon_code ? (
                  // The code is Latin: isolate it so its dashes and digits don't reorder the RTL label.
                  <>
                    {tr.discountCode.split("{code}")[0]}
                    <bdi dir="ltr">{order.coupon_code}</bdi>
                    {tr.discountCode.split("{code}")[1]}
                  </>
                ) : (
                  tr.discount
                )}
              </span>
              <span className="whitespace-nowrap">−{cur(couponOff)}</span>
            </li>
          )}
          <li className="flex items-baseline justify-between gap-3 border-t sf-line pt-3 mt-1">
            <span className="font-bold">{t.total}</span>
            <span className="sf-price text-xl">{cur(order.total)}</span>
          </li>
        </ul>
        <MyDetails slug={slug} orderRef={order.ref} gov={gov} />
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8">
        <Link href={`/s/${slug}`} className="sf-muted sf-link inline-flex items-center min-h-11 text-sm">
          {t.back}
        </Link>
        <Link href={`/s/${slug}/track`} className="sf-muted sf-link inline-flex items-center min-h-11 text-sm">
          {tr.link}
        </Link>
        <ShareOrder title={f(m.store.meta.order, { ref: order.ref })} text={f(op.shareText, { store: store.name, ref: order.ref })} />
      </div>
    </div>
  );
}
