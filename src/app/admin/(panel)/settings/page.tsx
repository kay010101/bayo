import type { Metadata } from "next";
import { dateFmt, f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/admin";
import { sql } from "@/lib/db";
import { getSettings } from "@/lib/platform";
import { AddAdminForm, ChangePasswordForm, SettingsForm } from "../../forms";
import { PageHeader } from "../../ui";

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
      <PageHeader title={t.title} sub={t.sub} />
      <section className="panel p-5 md:p-7">
        <SettingsForm s={s} />
      </section>
      <section className="panel p-5 md:p-7" aria-labelledby="admins">
        <h2 id="admins" className="text-lg font-bold">{t.admins}</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {admins.map((a) => (
            <li key={a.id} className="py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-chip text-sm font-semibold" aria-hidden>{a.name.trim().charAt(0).toUpperCase()}</span>
              <span className="min-w-0 flex-1 basis-40">
                <span className="flex flex-wrap items-center gap-x-2 font-medium">
                  {a.name}
                  {a.id === me.id && <span className="text-muted font-normal">{t.you}</span>}
                </span>
                <span className="block text-xs text-muted truncate"><bdi dir="ltr">{a.email}</bdi></span>
              </span>
              <span className="text-xs text-muted tabular-nums">{a.last_login_at ? f(t.lastLogin, { date: fmtDateTime.format(new Date(a.last_login_at)) }) : t.never}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 pt-5 border-t border-line"><AddAdminForm /></div>
      </section>
      <section className="panel p-5 md:p-7" aria-labelledby="pw">
        <h2 id="pw" className="text-lg font-bold">{t.myPassword}</h2>
        <div className="mt-4"><ChangePasswordForm /></div>
      </section>
    </div>
  );
}
