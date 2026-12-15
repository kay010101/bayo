import Link from "next/link";

/**
 * Teaser for a Pro feature on a Basic store: shows what the merchant is missing (ideally with their own numbers)
 * and links to billing. Pages render real data for Pro/trial stores and this card (plus any teaser numbers) for Basic.
 */
export function ProLock({ title, body, cta, href = "/dashboard/billing" }: { title: string; body: string; cta: string; href?: string }) {
  return (
    <div className="panel p-5 flex flex-col gap-3 items-start">
      <span className="tag tag-flat text-xs inline-flex items-center gap-1">
        <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        Pro
      </span>
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="text-muted">{body}</p>
      <Link href={href} className="btn btn-primary">{cta}</Link>
    </div>
  );
}
