"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";
import { useCart } from "@/lib/cart";

export function CartLink({ slug }: { slug: string }) {
  const { m, locale } = useI18n();
  const { count } = useCart(slug);
  return (
    <Link
      href={`/s/${slug}/cart`}
      className="relative sf-pill flex items-center gap-2 h-10"
      aria-label={f(m.store.header.cartLabel, { count: num(count, locale) })}
    >
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        <path d="M4 7h16l-1.5 13h-13zM8 7a4 4 0 0 1 8 0" />
      </svg>
      <span className="max-sm:sr-only">{m.store.header.cart}</span>
      {count > 0 && (
        <span className="min-w-6 h-6 px-1.5 rounded-full grid place-items-center text-xs font-bold" style={{ background: "var(--accent)", color: "var(--accent-fg)" }} aria-hidden>
          {num(count, locale)}
        </span>
      )}
    </Link>
  );
}
