"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";
import { imgSrcSet, imgUrl, type Dims } from "@/lib/img";

type Props = { name: string; images: { id: string; dims: Dims }[] };

const MAIN_SIZES = "(min-width: 1152px) 544px, (min-width: 768px) calc(50vw - 40px), 100vw";

/**
 * Swipe gallery built on native scroll-snap (no library): swipe on phones, thumbnails, arrow keys,
 * prev/next buttons on larger screens. Works in RTL and LTR.
 */
export function Gallery({ name, images }: Props) {
  const { m, locale } = useI18n();
  const t = m.store.product;
  const track = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const total = images.length;

  const go = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el) return;
      const n = Math.max(0, Math.min(total - 1, i));
      const rtl = getComputedStyle(el).direction === "rtl";
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // In RTL, scrollLeft runs from 0 to negative values.
      el.scrollTo({ left: (rtl ? -1 : 1) * n * el.clientWidth, behavior: smooth ? "smooth" : "auto" });
      setActive(n);
    },
    [total],
  );

  // Follow the swipe: the slide nearest the centre is the active one.
  useEffect(() => {
    const el = track.current;
    if (!el || total < 2) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (el.clientWidth) setActive(Math.round(Math.abs(el.scrollLeft) / el.clientWidth));
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [total]);

  function onKey(e: React.KeyboardEvent) {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    if (e.key === forward) go(active + 1);
    else if (e.key === back) go(active - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(total - 1);
    else return;
    e.preventDefault();
  }

  const many = total > 1;

  return (
    <div className="md:sticky md:top-20 max-md:-mx-4">
      <section aria-roledescription="carousel" aria-label={t.gallery} className="relative group/gal">
        <ul
          ref={track}
          // Focusable so keyboard users can use the arrow keys.
          tabIndex={many ? 0 : undefined}
          onKeyDown={many ? onKey : undefined}
          className="sf-gallery sf-mainshot sf-card sf-ph flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain max-md:!rounded-none"
        >
          {images.map((img, i) => (
            <li
              key={img.id}
              className="relative w-full h-full shrink-0 snap-center snap-always"
              aria-roledescription="slide"
              aria-label={f(t.slideOf, { n: num(i + 1, locale), total: num(total, locale) })}
              aria-hidden={many && i !== active ? true : undefined}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgUrl(img.id, 960)!}
                srcSet={imgSrcSet(img.id, img.dims.width)}
                sizes={MAIN_SIZES}
                width={img.dims.width}
                height={img.dims.height}
                alt={i === 0 ? name : `${name} (${num(i + 1, locale)})`}
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : "low"}
                decoding={i === 0 ? "auto" : "async"}
                draggable={false}
                className="sf-img w-full h-full object-cover"
              />
            </li>
          ))}
        </ul>

        {many && (
          <>
            <span className="sf-count absolute bottom-3 end-3 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums md:hidden" dir="ltr" aria-hidden>
              {num(active + 1, locale)} / {num(total, locale)}
            </span>
            <button
              type="button"
              onClick={() => active > 0 && go(active - 1)}
              // aria-disabled keeps keyboard focus at the first/last photo (disabled would drop it to <body>).
              aria-disabled={active === 0}
              aria-label={t.prev}
              className="sf-gal-btn absolute top-1/2 -translate-y-1/2 start-3"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => active < total - 1 && go(active + 1)}
              aria-disabled={active === total - 1}
              aria-label={t.next}
              className="sf-gal-btn absolute top-1/2 -translate-y-1/2 end-3"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
            <p className="sr-only" aria-live="polite">
              {f(t.slideOf, { n: num(active + 1, locale), total: num(total, locale) })}
            </p>
          </>
        )}
      </section>

      {many && (
        <ul className="mt-3 flex gap-2.5 overflow-x-auto px-4 md:px-1 py-1.5" aria-label={t.gallery}>
          {images.map((img, i) => (
            <li key={img.id} className="shrink-0">
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={f(t.image, { n: num(i + 1, locale) })}
                aria-current={i === active ? "true" : undefined}
                className="sf-thumb sf-card sf-ph block w-16 h-20 overflow-hidden"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgUrl(img.id, 160)!}
                  width={64}
                  height={80}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="sf-img w-full h-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
