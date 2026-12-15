import { getI18n } from "@/i18n/server";
import { getMerchant } from "@/lib/auth";
import { H2 } from "../_ui/kit";
import { AccountSecurityForms } from "./AccountSecurityForms";

/**
 * Settings → "Your account": change your own password and sign out other devices. Works for the owner and for
 * staff (each changes only their own account). Hidden behind a note while an admin is inside the dashboard.
 */
export default async function AccountSecurity() {
  const [me, { m }] = await Promise.all([getMerchant(), getI18n()]);
  if (!me) return null;
  const t = m.dashboard.accountSecurity;
  return (
    <section id="set-account" aria-labelledby="set-account-title" className="panel p-5 md:p-6 scroll-mt-32 lg:scroll-mt-24">
      <h2 id="set-account-title" className={H2}>{t.title}</h2>
      <p className="text-sm text-muted mt-1">{t.note}</p>
      <div className="mt-5">
        {me.impersonatedBy ? (
          <p className="rounded-[20px] bg-chip px-4 py-3.5 text-sm leading-relaxed">{t.impersonating}</p>
        ) : (
          <AccountSecurityForms />
        )}
      </div>
    </section>
  );
}
