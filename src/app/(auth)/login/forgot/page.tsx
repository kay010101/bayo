import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { getSettings } from "@/lib/platform";
import { ForgotOwner } from "./ForgotOwner";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.auth.meta.forgot };
}

/**
 * Bayo has no SMS or email, so a lost password is recovered by people:
 * - the store owner messages Bayo support on WhatsApp (an admin resets the owner's password from /admin),
 * - a staff member asks the store owner (Team page → new password).
 * Support number: the admin's platform setting, else the BAYO_SUPPORT_WHATSAPP env var.
 */
export default async function ForgotPage() {
  const [settings, { m }] = await Promise.all([getSettings(), getI18n()]);
  const t = m.auth.forgot;
  const support = settings.support_whatsapp || normalizeIraqiPhone(process.env.BAYO_SUPPORT_WHATSAPP ?? "") || null;

  return (
    <>
      <h1 className="text-[2rem] sm:text-4xl font-bold">{t.title}</h1>
      <p className="mt-3 text-muted">{t.sub}</p>

      <div className="mt-9 grid gap-5">
        <section aria-labelledby="forgot-owner" className="panel p-5 sm:p-6 grid gap-4">
          <div className="flex items-start gap-3">
            <span aria-hidden className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-chip text-bayo">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9h16l-1 11H5zM4 9l2-5h12l2 5M9 13a3 3 0 0 0 6 0" />
              </svg>
            </span>
            <div className="min-w-0">
              <h2 id="forgot-owner" className="text-lg font-semibold">{t.ownerTitle}</h2>
              <p className="mt-1 text-sm text-muted leading-relaxed">{t.ownerText}</p>
            </div>
          </div>
          {support ? <ForgotOwner support={support} /> : <p className="text-sm text-muted">{t.noSupport}</p>}
        </section>

        <section aria-labelledby="forgot-staff" className="panel p-5 sm:p-6 flex items-start gap-3">
          <span aria-hidden className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-chip text-bayo">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />
            </svg>
          </span>
          <div className="min-w-0">
            <h2 id="forgot-staff" className="text-lg font-semibold">{t.staffTitle}</h2>
            <p className="mt-1 text-sm text-muted leading-relaxed">{t.staffText}</p>
          </div>
        </section>
      </div>

      <p className="mt-7 text-center">
        <Link href="/login" className="inline-flex items-center min-h-11 text-bayo font-medium underline underline-offset-4 decoration-1 hover:decoration-2">
          {t.back}
        </Link>
      </p>
    </>
  );
}
