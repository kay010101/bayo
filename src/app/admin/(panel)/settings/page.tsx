import type { Metadata } from "next";
import { dateFmt, f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/admin";
import { sql } from "@/lib/db";
import { getSettings } from "@/lib/platform";
import { AddAdminForm, ChangePasswordForm, SettingsForm } from "../../forms";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.settings };
}

export default async function Settings() {
  const [me, { m, locale }] = await Promise.all([requireAdmin(), getI18n()]);
  const t = m.admin.settings;
  const fmtDateTime = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const [s, admins] = await Promise.all([
    getSettings(),
    sql<{ id: string; name: string; email: string; last_login_at: Date | null }[]>`select id, name, email, last_login_at from admins order by created_at`,
  ]);
  return (
    <div className="grid gap-6 max-w-3xl">
      <header>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-muted mt-1">{t.sub}</p>
      </header>
      <section className="panel p-5 md:p-6">
        <SettingsForm s={s} />
      </section>
      <section className="panel p-5 md:p-6" aria-labelledby="admins">
        <h2 id="admins" className="text-lg font-bold">{t.admins}</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {admins.map((a) => (
            <li key={a.id} className="py-2.5 flex flex-wrap items-center gap-x-3">
              <span className="font-medium">{a.name}{a.id === me.id && <span className="text-muted"> {t.you}</span>}</span>
              <span className="text-muted" dir="ltr">{a.email}</span>
              <span className="ms-auto text-xs text-muted">{a.last_login_at ? f(t.lastLogin, { date: fmtDateTime.format(new Date(a.last_login_at)) }) : t.never}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5"><AddAdminForm /></div>
      </section>
      <section className="panel p-5 md:p-6" aria-labelledby="pw">
        <h2 id="pw" className="text-lg font-bold">{t.myPassword}</h2>
        <div className="mt-4"><ChangePasswordForm /></div>
      </section>
    </div>
  );
}
