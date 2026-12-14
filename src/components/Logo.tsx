import Link from "next/link";

/** Wordmark: "بايو" with the price-tag hole as the dot of the brand. */
export function Logo({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2 ${className}`} aria-label="بايو، الصفحة الرئيسية">
      <span
        aria-hidden
        className="grid place-items-center w-9 h-9 rounded-[10px_18px_18px_10px] bg-tag -rotate-6"
      >
        <span className="w-2.5 h-2.5 rounded-full bg-paper ring-[1.5px] ring-ink" />
      </span>
      <span className="display text-[1.6rem] font-bold leading-none tracking-tight">بايو</span>
    </Link>
  );
}
