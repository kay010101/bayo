import type { Metadata } from "next";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { pushPublicKey } from "@/lib/push";
import { logout } from "../../(auth)/actions";
import { NotificationsCard } from "../settings/NotificationsCard";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.nav.appLong };
}

/**
 * Install the merchant app and turn on new-order notifications for this device.
 * Every signed-in user (owner or staff) reaches it: from the sidebar, the phone header, settings and the staff phone bar.
 */
export default async function AppPage() {
  await requireStore();
  const { m } = await getI18n();
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-3xl font-bold">{m.merchant.push.title}</h1>
        <p className="text-muted mt-1 max-w-2xl">{m.merchant.push.note}</p>
      </div>
      <NotificationsCard publicKey={pushPublicKey()} titled={false} />
      {/* Phones have no sidebar: staff have no settings page, so logging out is offered here too. */}
      <section aria-label={m.dashboard.shell.account} className="md:hidden panel p-5 flex justify-end">
        <form action={logout}>
          <button className="btn btn-sm btn-quiet min-h-11">{m.dashboard.shell.logout}</button>
        </form>
      </section>
    </div>
  );
}
