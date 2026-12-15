"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";
import { useCart } from "@/lib/cart";
import { BagIcon } from "./_ui/icons";

export function CartLink({ slug }: { slug: string }) {
  const { m, locale } = useI18n();
  const { count } = useCart(slug);
  return (
    <Link href={`/s/${slug}/cart`} className="sf-hbtn relative" aria-label={f(m.store.header.cartLabel, { count: num(count, locale) })}>
      <BagIcon className="w-5 h-5" />
      <span className="max-sm:sr-only">{m.store.header.cart}</span>
      {count > 0 && (
        // Re-keyed on the count, so the badge pops every time something is added or removed.
        <span key={count} className="sf-badge sm:-me-1 max-sm:absolute max-sm:-top-1 max-sm:-end-1" aria-hidden>
          {num(count, locale)}
        </span>
      )}
    </Link>
  );
}
