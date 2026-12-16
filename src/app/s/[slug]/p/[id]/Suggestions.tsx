"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { f, money } from "@/i18n/format";
import { useCart } from "@/lib/cart";
import { imgUrl } from "@/lib/img";
import { CheckIcon, PhotoPlaceholder, PlusIcon } from "../../_ui/icons";
import { track } from "../../_ui/pixel";

/** Same shape as Suggestion in src/app/api/s/[slug]/offers/data.ts (kept local: that file is server-only). */
export type SuggestItem = {
  id: string;
  name: string;
  price: number;
  comparePrice: number | null;
  image: string | null;
  hasOptions: boolean;
  stock: number | null;
  bundle: boolean;
};

/**
 * "يكمّل طلبك" / "يكمّلها": a sideways strip of up to `max` products that go with the cart or the product shown.
 * One tap adds a product without options; one with sizes/colours links to its page to choose first. Products already
 * in the cart (or whose stock is all in the cart) drop out, and the next one moves up.
 */
export function Suggestions({
  slug,
  items,
  title,
  max = 4,
  className = "",
  /** Inside a padded card (the cart summary): the strip bleeds to the card's edges. */
  inCard = false,
  /** IQD this product would save by completing a bundle offer with the cart (0 = none). The cart passes it. */
  saving,
}: {
  slug: string;
  items: SuggestItem[];
  title: string;
  max?: number;
  className?: string;
  inCard?: boolean;
  saving?: (p: SuggestItem) => number;
}) {
  const { m, locale } = useI18n();
  const t = m.store.offers;
  const { lines, add } = useCart(slug);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [live, setLive] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const headId = useId();
  useEffect(() => () => clearTimeout(timer.current), []);

  const inCart = (id: string) => lines.reduce((a, l) => (l.productId === id ? a + l.qty : a), 0);
  // The one just added stays a moment with its tick, then gives its place to the next suggestion.
  const shown = items.filter((p) => p.id === justAdded || (inCart(p.id) === 0 && (p.stock === null || p.stock > 0))).slice(0, max);
  if (!shown.length) return null;

  function addOne(p: SuggestItem) {
    add({ productId: p.id, name: p.name, price: p.price, image: p.image, choices: {} }, 1);
    track("AddToCart", { name: p.name, items: [{ id: p.id, qty: 1, price: p.price }], value: p.price });
    setJustAdded(p.id);
    setLive(f(t.addedLive, { name: p.name }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setJustAdded(null), 1600);
  }

  return (
    <section className={className} aria-labelledby={headId}>
      <h2 id={headId} className="sf-display text-lg font-bold">
        {title}
      </h2>
      <p className="sr-only" role="status" aria-live="polite">
        {live}
      </p>
      <ul className={`sf-strip mt-3 ${inCard ? "-mx-5 !px-5 [scroll-padding-inline:1.25rem]" : "-mx-4"}`}>
        {shown.map((p) => {
          const added = justAdded === p.id;
          const save = saving?.(p) ?? 0;
          return (
            <li key={p.id} className="flex-none w-[8.75rem] snap-start grid content-start gap-2">
              <Link href={`/s/${slug}/p/${p.id}`} className="sf-product group grid gap-2">
                <span className="sf-shot sf-card sf-ph relative block overflow-hidden aspect-[4/5]">
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imgUrl(p.image, 320)!} width={140} height={175} alt="" loading="lazy" decoding="async" className="sf-img w-full h-full object-cover" />
                  ) : (
                    <PhotoPlaceholder />
                  )}
                </span>
                <span className="grid gap-0.5">
                  <span className="text-sm font-medium leading-snug line-clamp-2">{p.name}</span>
                  <span className="flex flex-wrap items-baseline gap-x-1.5">
                    <span className="sf-price text-sm">{money(p.price, locale)}</span>
                    {p.comparePrice && (
                      <s className="sf-was text-xs">
                        <span className="sr-only">{m.store.home.oldPrice}: </span>
                        {money(p.comparePrice, locale)}
                      </s>
                    )}
                  </span>
                  {save > 0 && <span className="text-xs font-semibold leading-snug">{f(t.bundleSave, { amount: money(save, locale) })}</span>}
                </span>
              </Link>
              {p.hasOptions ? (
                <Link
                  href={`/s/${slug}/p/${p.id}`}
                  className="sf-btn sf-btn-outline w-full !py-1.5 !px-3 text-sm min-h-10"
                  aria-label={f(t.chooseLabel, { name: p.name })}
                >
                  {t.choose}
                </Link>
              ) : (
                <button
                  type="button"
                  className="sf-btn sf-btn-outline w-full !py-1.5 !px-3 text-sm min-h-10"
                  onClick={() => !added && addOne(p)}
                  aria-label={added ? f(t.addedLive, { name: p.name }) : f(t.addLabel, { name: p.name })}
                  aria-disabled={added || undefined}
                >
                  {added ? <CheckIcon className="sf-tick w-4 h-4" /> : <PlusIcon className="w-4 h-4" />}
                  {added ? t.added : t.add}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
