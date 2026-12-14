"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { f, money, num } from "@/i18n/format";
import { MAX_QTY, useCart } from "@/lib/cart";
import type { ProductOption } from "@/lib/db";
import { track } from "../../_ui/pixel";

type Props = {
  slug: string;
  storeName: string;
  whatsapp: string;
  /** stock: null = not tracked (no limit). */
  product: { id: string; name: string; price: number; options: ProductOption[]; image: string | null; stock: number | null };
};

/** At or below this many left the page shows "only {n} left" (same as the store grid). */
const LOW_STOCK = 3;

/** The interactive part of the product page: options, quantity, add/buy, and a buy bar pinned to the bottom on phones. */
export function ProductBuy({ slug, storeName, whatsapp, product }: Props) {
  const router = useRouter();
  const { m, locale } = useI18n();
  const t = m.store.product;
  const st = m.store.stock;
  const { add, lines } = useCart(slug);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [qtyWanted, setQty] = useState(1);
  // Stock is a hint here (the order API is the authority): never offer more than is left minus what is already in the cart.
  const { stock } = product;
  const soldOut = stock !== null && stock <= 0;
  const inCart = lines.reduce((a, l) => (l.productId === product.id ? a + l.qty : a), 0);
  const room = stock === null ? MAX_QTY : Math.min(MAX_QTY, stock - inCart);
  const full = !soldOut && room <= 0; // everything that is left is already in the cart
  const qty = Math.max(1, Math.min(qtyWanted, room));
  const capped = stock !== null && room > 0 && room < MAX_QTY && qty >= room;
  const [missing, setMissing] = useState("");
  const [added, setAdded] = useState(false);
  const [barVisible, setBarVisible] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The bottom bar shows while the main buttons are off screen (phones only, via CSS).
  useEffect(() => {
    const el = actions.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setBarVisible(!e.isIntersecting), { rootMargin: "0px 0px -40px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  function commit() {
    if (soldOut || full) return false;
    const needIdx = product.options.findIndex((o) => !choices[o.name]);
    if (needIdx >= 0) {
      setMissing(product.options[needIdx].name);
      // Bring the option into view and put focus on it, so the reason is obvious (also from the bottom bar).
      const box = document.getElementById(`opt-${needIdx}`);
      box?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      box?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
      return false;
    }
    add({ productId: product.id, name: product.name, price: product.price, image: product.image, choices }, qty);
    track("AddToCart", { name: product.name, items: [{ id: product.id, qty, price: product.price }], value: product.price * qty });
    return true;
  }

  function addToCart() {
    if (!commit()) return;
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 4000);
  }
  function buyNow() {
    // All the stock is already in the cart: buying now just means going to it.
    if (full || commit()) router.push(`/s/${slug}/cart`);
  }

  const ask = `https://wa.me/${whatsapp}?text=${encodeURIComponent(f(t.askMessage, { store: storeName, product: product.name }))}`;

  return (
    <>
      {product.options.map((o, oi) => (
        <fieldset key={o.name} id={`opt-${oi}`} className="mt-6 scroll-mt-24" aria-describedby={missing === o.name ? `opt-${oi}-err` : undefined}>
          <legend className="font-semibold mb-2">{o.name}</legend>
          <div className="flex flex-wrap gap-2">
            {o.values.map((v) => (
              <label key={v} className="sf-opt">
                <input
                  type="radio"
                  name={`opt-${oi}`}
                  value={v}
                  checked={choices[o.name] === v}
                  onChange={() => {
                    setChoices((c) => ({ ...c, [o.name]: v }));
                    if (missing === o.name) setMissing("");
                  }}
                />
                <span className="sf-pill min-w-12 h-11 px-4 inline-flex items-center justify-center">
                  <bdi>{v}</bdi>
                </span>
              </label>
            ))}
          </div>
          {missing === o.name && (
            <p id={`opt-${oi}-err`} role="alert" className="sf-bad mt-2 text-sm font-medium">
              {f(t.chooseFirst, { option: o.name })}
            </p>
          )}
        </fieldset>
      ))}

      {stock !== null && stock > 0 && stock <= LOW_STOCK && (
        <p className="sf-bad mt-6 font-semibold">{f(st.left, { n: num(stock, locale) })}</p>
      )}

      {soldOut ? (
        <div className="mt-8 grid gap-3">
          <p role="status" className="sf-card px-4 py-3 text-pretty">
            <span className="font-bold">{st.soldOut}. </span>
            <span className="sf-muted">{st.soldOutNote}</span>
          </p>
          {/* Not a real button target: stays visibly off on every theme. */}
          <button type="button" className="sf-btn w-full text-lg" disabled style={{ cursor: "not-allowed" }}>
            {st.soldOut}
          </button>
          <a href={ask} target="_blank" rel="noopener" className="sf-btn sf-btn-outline w-full">
            {t.ask}
          </a>
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-center gap-3">
            <span className="font-semibold" id="qty-label">
              {t.qty}
            </span>
            <div role="group" aria-labelledby="qty-label" className="flex items-center sf-pill p-0 h-12">
              <button type="button" className="w-12 h-12 text-xl disabled:opacity-40" onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1} aria-label={t.less}>
                −
              </button>
              <output className="w-8 text-center font-semibold tabular-nums" aria-live="polite">
                {num(qty, locale)}
              </output>
              <button type="button" className="w-12 h-12 text-xl disabled:opacity-40" onClick={() => setQty(Math.min(room, qty + 1))} disabled={qty >= room} aria-label={t.more}>
                +
              </button>
            </div>
          </div>
          {(capped || full) && (
            <p className="sf-muted mt-2 text-sm" aria-live="polite">
              {full ? st.allInCart : f(st.max, { n: num(room, locale) })}
            </p>
          )}

          <div ref={actions} className="mt-8 grid gap-3">
            <button type="button" className="sf-btn w-full text-lg" onClick={buyNow}>
              {t.buyNow}
            </button>
            <button type="button" className="sf-btn sf-btn-outline w-full" onClick={addToCart} disabled={full} style={full ? { cursor: "not-allowed" } : undefined}>
              {added ? (
                <>
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="m5 12 5 5 9-10" />
                  </svg>
                  {t.added}
                </>
              ) : (
                t.addToCart
              )}
            </button>
            <p className="min-h-6 text-center text-sm" aria-live="polite">
              {added && (
                <Link href={`/s/${slug}/cart`} className="font-semibold underline underline-offset-4">
                  {t.viewCart}
                </Link>
              )}
            </p>
            <a href={ask} target="_blank" rel="noopener" className="sf-muted text-center text-sm underline underline-offset-4 py-2">
              {t.ask}
            </a>
          </div>
        </>
      )}

      {/* Phones: price + buy pinned to the bottom while the main buttons are scrolled away (not when sold out). */}
      {!soldOut && (
        <div className="sf-bar sf-bar-phone" data-show={barVisible || undefined} aria-hidden={!barVisible || undefined} inert={!barVisible}>
          <div className="min-w-0 flex-1">
            <p className="sf-muted text-xs truncate">{product.name}</p>
            <p className="sf-display font-bold whitespace-nowrap">{money(product.price * qty, locale)}</p>
          </div>
          <button
            type="button"
            className="sf-btn sf-btn-outline !px-0 w-12 shrink-0"
            onClick={addToCart}
            disabled={full}
            style={full ? { cursor: "not-allowed" } : undefined}
            aria-label={added ? t.added : t.addToCart}
          >
            {added ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m5 12 5 5 9-10" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
                <path d="M4 7h16l-1.5 13h-13zM8 7a4 4 0 0 1 8 0M12 11v5M9.5 13.5h5" />
              </svg>
            )}
          </button>
          <button type="button" className="sf-btn shrink-0" onClick={buyNow}>
            {t.buyNow}
          </button>
        </div>
      )}
    </>
  );
}
