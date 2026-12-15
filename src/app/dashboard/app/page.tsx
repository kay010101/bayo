import type { Metadata } from "next";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { pushPublicKey } from "@/lib/push";
import { logout } from "../../(auth)/actions";
import { NotificationsCard } from "../settings/NotificationsCard";
import AccountSecurity from "../settings/AccountSecurity";
import { Icon, PageHeader } from "../_ui/kit";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.nav.appLong };
}

/**
 * Install the merchant app and turn on new-order notifications for this device.
 * Every signed-in user (owner or staff) reaches it: from the sidebar, the phone header, settings and the staff phone bar.
 */
export default async function AppPage() {
  const me = await requireStore();
  const { m } = await getI18n();
  return (
    <div className="grid gap-6">
      <PageHeader title={m.merchant.push.title} sub={m.merchant.push.note} />
      <NotificationsCard publicKey={pushPublicKey()} titled={false} />
      {/* Staff have no settings page: their own password / devices card lives here. Owners have it in settings. */}
      {me.role === "staff" && <AccountSecurity />}
      {/* Phones have no sidebar: staff have no settings page, so logging out is offered here too. */}
      <section aria-label={m.dashboard.shell.account} className="md:hidden panel p-5 flex justify-end">
        <form action={logout}>
          <button className="btn btn-sm btn-quiet min-h-11">
            <Icon name="logout" flip />
            {m.dashboard.shell.logout}
          </button>
        </form>
      </section>
    </div>
  );
}
