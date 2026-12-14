import { requireAdmin } from "@/lib/admin";
import { sql } from "@/lib/db";
import { getSettings } from "@/lib/platform";
import { AddAdminForm, ChangePasswordForm, SettingsForm } from "../../forms";
import { fmtDateTime } from "../../ui";

export const metadata = { title: "الإعدادات" };

export default async function Settings() {
  const me = await requireAdmin();
  const [s, admins] = await Promise.all([
    getSettings(),
    sql<{ id: string; name: string; email: string; last_login_at: Date | null }[]>`select id, name, email, last_login_at from admins order by created_at`,
  ]);
  return (
    <div className="grid gap-6 max-w-3xl">
      <header>
        <h1 className="text-3xl font-bold">إعدادات المنصة</h1>
        <p className="text-muted mt-1">تنطبق على كل بايو.</p>
      </header>
      <section className="panel p-5 md:p-6">
        <SettingsForm s={s} />
      </section>
      <section className="panel p-5 md:p-6" aria-labelledby="admins">
        <h2 id="admins" className="text-lg font-bold">الأدمنية</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {admins.map((a) => (
            <li key={a.id} className="py-2.5 flex flex-wrap items-center gap-x-3">
              <span className="font-medium">{a.name}{a.id === me.id && <span className="text-muted"> (إنت)</span>}</span>
              <span className="text-muted" dir="ltr">{a.email}</span>
              <span className="ms-auto text-xs text-muted">{a.last_login_at ? `آخر دخول ${fmtDateTime.format(new Date(a.last_login_at))}` : "ما دخل بعد"}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5"><AddAdminForm /></div>
      </section>
      <section className="panel p-5 md:p-6" aria-labelledby="pw">
        <h2 id="pw" className="text-lg font-bold">كلمة سرّك</h2>
        <div className="mt-4"><ChangePasswordForm /></div>
      </section>
    </div>
  );
}
