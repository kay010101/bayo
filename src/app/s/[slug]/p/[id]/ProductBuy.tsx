"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { f, money, num } from "@/i18n/format";
import { useCart } from "@/lib/cart";
import type { ProductOption } from "@/lib/db";

type Props = {
  slug: string;
  storeName: string;
  whatsapp: string;
  product: {
    id: string;
    name: string;
    description: string;
    price: number;
    compare_price: number | null;
    options: ProductOption[];
    images: string[];
  };
};

export function ProductBuy({ slug, storeName, whatsapp, product }: Props) {
  const router = useRouter();
  const { m, locale } = useI18n();
  const t = m.store.product;
  const { add } = useCart(slug);
  const [active, setActive] = useState(0);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);
  const [missing, setMissing] = useState("");
  const [added, setAdded] = useState(false);

  function commit() {
    const need = product.options.find((o) => !choices[o.name]);
    if (need) {
      setMissing(need.name);
      return false;
    }
    add({ productId: product.id, name: product.name, price: product.price, image: product.images[0] ?? null, choices }, qty);
    return true;
  }

  const ask = `https://wa.me/${whatsapp}?text=${encodeURIComponent(f(t.askMessage, { store: storeName, product: product.name }))}`;

  return (
    <div className="mt-4 grid md:grid-cols-2 gap-8 md:gap-12">
      <div>
        <div className="sf-card aspect-[4/5] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/img/${product.images[active]}`} alt={product.name} className="w-full h-full object-cover" />
        </div>
        {product.images.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto">
            {product.images.map((img, i) => (
              <button
                key={img}
                type="button"
                onClick={() => setActive(i)}
                aria-label={f(t.image, { n: num(i + 1, locale) })}
                aria-pressed={i === active}
                className="shrink-0 w-16 h-20 sf-card overflow-hidden ring-offset-2 aria-pressed:ring-2"
                style={{ ["--tw-ring-color" as string]: "var(--accent)", ["--tw-ring-offset-color" as string]: "var(--sf-bg)" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/img/${img}`} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="md:pt-4">
        <h1 className="sf-display text-3xl md:text-4xl font-bold leading-tight">{product.name}</h1>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-3">
          <span className="sf-display text-2xl font-bold whitespace-nowrap">{money(product.price, locale)}</span>
          {product.compare_price && (
            <s className="sf-muted whitespace-nowrap">
              <span className="sr-only">{m.store.home.oldPrice}: </span>
              {money(product.compare_price, locale)}
            </s>
          )}
        </div>

        {product.options.map((o) => (
          <fieldset key={o.name} className="mt-6">
            <legend className="font-semibold mb-2">
              {o.name}
              {missing === o.name && (
                <span role="alert" className="sf-bad ms-2 text-sm font-normal">
                  {f(t.chooseFirst, { option: o.name })}
                </span>
              )}
            </legend>
            <div role="radiogroup" aria-label={o.name} className="flex flex-wrap gap-2">
              {o.values.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={choices[o.name] === v}
                  onClick={() => {
                    setChoices((c) => ({ ...c, [o.name]: v }));
                    if (missing === o.name) setMissing("");
                  }}
                  className="sf-pill min-w-12 h-11 px-4"
                >
                  <bdi>{v}</bdi>
                </button>
              ))}
            </div>
          </fieldset>
        ))}

        <div className="mt-6 flex items-center gap-3">
          <span className="font-semibold" id="qty-label">{t.qty}</span>
          <div role="group" aria-labelledby="qty-label" className="flex items-center sf-pill p-0 h-11">
            <button type="button" className="w-11 h-11 text-xl" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label={t.less}>
              −
            </button>
            <span className="w-8 text-center font-semibold" aria-live="polite">{num(qty, locale)}</span>
            <button type="button" className="w-11 h-11 text-xl" onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label={t.more}>
              +
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-3">
          <button
            type="button"
            className="sf-btn w-full text-lg"
            onClick={() => {
              if (commit()) router.push(`/s/${slug}/cart`);
            }}
          >
            {t.buyNow}
          </button>
          <button
            type="button"
            className="sf-btn sf-btn-outline w-full"
            onClick={() => {
              if (commit()) {
                setAdded(true);
                setTimeout(() => setAdded(false), 2000);
              }
            }}
          >
            <span aria-live="polite">{added ? t.added : t.addToCart}</span>
          </button>
          <a href={ask} target="_blank" rel="noopener" className="sf-muted text-center text-sm underline underline-offset-4 py-2">
            {t.ask}
          </a>
        </div>

        {product.description && (
          <div className="mt-8 border-t sf-line pt-6">
            <h2 className="font-semibold mb-2">{t.details}</h2>
            <p className="sf-muted whitespace-pre-line">{product.description}</p>
          </div>
        )}
      </div>
    </div>
  );
}
