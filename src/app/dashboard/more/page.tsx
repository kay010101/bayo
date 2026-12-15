import Link from "next/link";
import { requireStore } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { moreItems } from "../nav-items";
import { PageHeader } from "../_ui/kit";

/** Phone "more" tab: every dashboard section the role can open, as big tap targets. */
export default async function MorePage() {
  const me = await requireStore();
  const { m } = await getI18n();
  const t = m.dashboard.nav;
  const label = (key: string) =>
    key === "coupons" ? m.dashboard.coupons.nav : key === "app" ? t.appLong : (t as Record<string, unknown>)[key] as string;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t.moreTitle} />
      <ul className="grid grid-cols-2 gap-3">
        {moreItems(me.role).map((it) => (
          <li key={it.key}>
            <Link href={it.href} className="panel flex flex-col items-start gap-3 p-4 min-h-24 hover:border-ink/30 transition-colors">
              <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={it.icon} />
              </svg>
              <span className="font-medium">{label(it.key)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
