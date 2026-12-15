"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useI18n } from "@/i18n/client";
import { f, money, num } from "@/i18n/format";
import { MAX_QTY, useCart } from "@/lib/cart";
import type { ProductOption } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { BagIcon, CheckIcon, MinusIcon, PlusIcon, WhatsAppIcon } from "../../_ui/icons";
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

const noop = () => () => {};
/** false in the server HTML and until React has hydrated this component, then true. */
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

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
  // Slow phones: a size tapped before hydration is checked in the DOM but not in state, and React would clear it.
  // Read those choices once on mount so the tap is kept.
  useEffect(() => {
    const early: Record<string, string> = {};
    product.options.forEach((o, oi) => {
      const el = document.querySelector<HTMLInputElement>(`input[name="opt-${oi}"]:checked`);
      if (el && o.values.includes(el.value)) early[o.name] = el.value;
    });
    if (!Object.keys(early).length) return;
    const id = requestAnimationFrame(() => setChoices((c) => ({ ...early, ...c })));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [added, setAdded] = useState(false);
  const [barVisible, setBarVisible] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // On a slow connection the page shows ~10 s before its script runs; a tap in that time did nothing. Until then the
  // buttons say so: dimmed after a short beat (CSS [data-wait]), busy for screen readers, and they ignore taps.
  const hydrated = useHydrated();
  // "Buy now" navigates to the cart: show it is on its way (a slow network can take seconds).
  const [going, startGoing] = useTransition();
  const wait = hydrated ? {} : ({ "data-wait": "", "aria-busy": true, "aria-disabled": true } as const);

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
    if (full || commit()) startGoing(() => router.push(`/s/${slug}/cart`));
  }

  const ask = `https://wa.me/${whatsapp}?text=${encodeURIComponent(f(t.askMessage, { store: storeName, product: product.name }))}`;

  return (
    <>
      {product.options.map((o, oi) => (
        <fieldset key={o.name} id={`opt-${oi}`} className="mt-6 scroll-mt-28" aria-describedby={missing === o.name ? `opt-${oi}-err` : undefined}>
          <legend className="sf-label mb-2.5">
            {o.name}
            {choices[o.name] && (
              <span className="sf-muted font-normal">
                {m.store.listSep}
                <bdi>{choices[o.name]}</bdi>
              </span>
            )}
          </legend>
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
                <span className="sf-pill min-w-12 h-11 px-4 inline-flex items-center justify-center font-medium">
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
        <p className="sf-bad mt-6 flex items-center gap-2 text-sm font-semibold">
          <span className="w-2 h-2 rounded-full" style={{ background: "currentColor" }} aria-hidden />
          {f(st.left, { n: num(stock, locale) })}
        </p>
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
          <a href={ask} target="_blank" rel="noopener" className="sf-btn sf-btn-outline w-full py-2.5">
            <WhatsAppIcon />
            {t.ask}
          </a>
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-center justify-between gap-3">
            <span className="sf-label" id="qty-label">
              {t.qty}
            </span>
            <div role="group" aria-labelledby="qty-label" className="sf-stepper">
              {/* aria-disabled, not disabled: a disabled button drops keyboard focus to <body> at the limit. */}
              <button type="button" onClick={() => qty > 1 && setQty(qty - 1)} aria-disabled={!hydrated || qty <= 1} data-wait={hydrated ? undefined : ""} aria-label={t.less}>
                <MinusIcon className="w-[18px] h-[18px]" />
              </button>
              <output className="w-9 text-center font-semibold tabular-nums" aria-live="polite">
                {num(qty, locale)}
              </output>
              <button type="button" onClick={() => qty < room && setQty(qty + 1)} aria-disabled={!hydrated || qty >= room} data-wait={hydrated ? undefined : ""} aria-label={t.more}>
                <PlusIcon className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>
          {(capped || full) && (
            <p className="sf-muted mt-2 text-sm" aria-live="polite">
              {full ? st.allInCart : f(st.max, { n: num(room, locale) })}
            </p>
          )}

          <div ref={actions} className="mt-6 grid gap-3">
            <button type="button" className="sf-btn w-full text-lg" onClick={buyNow} aria-busy={going || undefined} {...wait}>
              {going && <span className="sf-spin" aria-hidden />}
              {t.buyNow}
            </button>
            <button type="button" className="sf-btn sf-btn-outline w-full" onClick={addToCart} aria-disabled={full || undefined} style={full ? { cursor: "not-allowed" } : undefined} {...wait}>
              {added ? (
                <>
                  <CheckIcon className="sf-tick w-5 h-5" />
                  {t.added}
                </>
              ) : (
                <>
                  <BagIcon />
                  {t.addToCart}
                </>
              )}
            </button>
            {/* One quiet line under the buttons: the cart link right after adding, otherwise the WhatsApp question. */}
            <p className="min-h-11 grid place-items-center text-center text-sm" aria-live="polite">
              {added ? (
                <Link href={`/s/${slug}/cart`} className="sf-link font-semibold inline-flex items-center min-h-11">
                  {t.viewCart}
                </Link>
              ) : (
                <a href={ask} target="_blank" rel="noopener" className="sf-muted sf-link inline-flex items-center min-h-11">
                  {t.ask}
                </a>
              )}
            </p>
          </div>
        </>
      )}

      {/* Phones: price + buy pinned to the bottom while the main buttons are scrolled away (not when sold out). */}
      {!soldOut && (
        <div className="sf-bar sf-bar-phone" data-show={barVisible || undefined} aria-hidden={!barVisible || undefined} inert={!barVisible}>
          {product.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imgUrl(product.image, 160)!} width={40} height={48} alt="" decoding="async" className="w-10 h-12 shrink-0 object-cover" style={{ borderRadius: "min(var(--sf-radius), 8px)" }} />
          )}
          <div className="min-w-0 flex-1">
            <p className="sf-muted text-xs leading-tight truncate">{product.name}</p>
            <p className="sf-price leading-snug">{money(product.price * qty, locale)}</p>
          </div>
          <button
            type="button"
            className="sf-btn sf-btn-outline !px-0 w-12 shrink-0"
            onClick={addToCart}
            aria-disabled={full || undefined}
            style={full ? { cursor: "not-allowed" } : undefined}
            aria-label={added ? t.added : t.addToCart}
            {...wait}
          >
            {added ? <CheckIcon className="sf-tick w-5 h-5" /> : <BagIcon />}
          </button>
          <button type="button" className="sf-btn shrink-0 !px-6" onClick={buyNow} aria-busy={going || undefined} {...wait}>
            {going && <span className="sf-spin" aria-hidden />}
            {t.buyNow}
          </button>
        </div>
      )}
    </>
  );
}
