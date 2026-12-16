import Link from "next/link";
import { getI18n } from "@/i18n/server";

/** Billing with the Pro plan already picked: where every "upgrade" button on a teaser goes. */
export const UPGRADE_HREF = "/dashboard/billing?plan=pro";

/**
 * Teaser for a Pro feature on a Basic store: shows what the merchant is missing (ideally with their own numbers)
 * and links to billing with the Pro plan selected. Pages render real data for Pro/trial stores and this card (plus any
 * teaser numbers) for Basic.
 */
export async function ProLock({ title, body, cta, href = UPGRADE_HREF }: { title: string; body: string; cta: string; href?: string }) {
  const { m } = await getI18n();
  return (
    <div className="panel p-5 flex flex-col gap-3 items-start">
      <span className="tag tag-flat text-xs inline-flex items-center gap-1">
        <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        {m.common.plans.pro}
      </span>
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="text-muted">{body}</p>
      <Link href={href} className="btn btn-primary">{cta}</Link>
    </div>
  );
}
