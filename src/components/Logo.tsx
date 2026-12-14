"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/client";

/** Wordmark: "بايو" / "بایۆ" / "Bayo" with the price-tag hole as the dot of the brand. */
export function Logo({ href = "/", className = "" }: { href?: string; className?: string }) {
  const { m } = useI18n();
  return (
    <Link href={href} className={`inline-flex items-center gap-2 ${className}`} aria-label={m.dashboard.brand.home}>
      <span
        aria-hidden
        className="grid place-items-center w-9 h-9 rounded-[10px_18px_18px_10px] bg-tag -rotate-6"
      >
        {/* The punched hole shows the page through it; its rim stays dark because the tag stays yellow. */}
        <span className="w-2.5 h-2.5 rounded-full bg-paper ring-[1.5px] ring-on-tag" />
      </span>
      <span className="display text-[1.6rem] font-bold leading-none tracking-tight">{m.dashboard.brand.name}</span>
    </Link>
  );
}
