"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { f, money, num } from "@/i18n/format";
import { wall } from "./data";

/* eslint-disable @next/next/no-img-element */

// Keep the same cards mounted as they move between the foreground and the wings.
const products = [2, 8, 5, 1, 4, 0, 11, 3, 10, 7, 6, 9].map((i) => wall[i]);
const count = products.length;

function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={back ? "size-5 ltr:rotate-180" : "size-5 rtl:rotate-180"}
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h16m-7-7 7 7-7 7" />
    </svg>
  );
}

export function ProductDeck() {
  const { m, dir, locale } = useI18n();
  const [index, setIndex] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const step = (delta: number) => setIndex((i) => (i + delta + count) % count);
  const item = products[index];
  const labels = m.store.product;
  const forward = dir === "rtl" ? -1 : 1;

  return (
    <section
      aria-label={m.landing.sellsLabel}
      className="product-deck"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowRight" ? forward : -forward);
        }
      }}
    >
      <div
        className="deck-stage"
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchCancel={() => { start.current = null; }}
        onTouchEnd={(e) => {
          if (!start.current) return;
          const dx = start.current.x - e.changedTouches[0].clientX;
          const dy = start.current.y - e.changedTouches[0].clientY;
          start.current = null;
          if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.5)) step(Math.sign(dx) * forward);
        }}
      >
        <svg aria-hidden className="deck-rays" viewBox="0 0 82 76" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round">
          <path d="M30 38 7 16M53 28 50 5M21 60 4 57" />
        </svg>
        {products.map((product, i) => {
          const distance = (i - index + count) % count;
          if (distance > 1 && distance < count - 1) return null;
          const side = distance === count - 1 ? -1 : distance;
          return (
            <div className="deck-photo" key={product.id} data-side={side}>
              <img src={product.src} alt="" draggable={false} fetchPriority={i === 0 ? "high" : "auto"} />
              {side !== 0 && (
                <button type="button" tabIndex={-1} className="absolute inset-0 cursor-pointer rounded-[inherit]"
                  onClick={() => step(side)} aria-label={m.landing.products[product.id]} />
              )}
            </div>
          );
        })}
        <span className="deck-price tag shadow-lift" aria-hidden>{money(item.price, locale)}</span>
        <div className="deck-caption">
          <button type="button" className="deck-step" aria-label={labels.prev} onClick={() => step(-1)}><Arrow back /></button>
          <span aria-live="polite" aria-atomic="true" className="font-semibold">
            {m.landing.products[item.id]}
            <span className="sr-only"> {money(item.price, locale)}. {f(labels.slideOf, { n: num(index + 1, locale), total: num(count, locale) })}</span>
          </span>
          <button type="button" className="deck-step" aria-label={labels.next} onClick={() => step(1)}><Arrow /></button>
        </div>
      </div>
    </section>
  );
}
