import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Preferences } from "@/components/Preferences";
import { getI18n } from "@/i18n/server";
import { getAdmin } from "@/lib/admin";
import { LoginForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: { absolute: `${m.admin.meta.login} | ${m.admin.brand}` }, robots: { index: false, follow: false } };
}

export default async function AdminLogin() {
  if (await getAdmin()) redirect("/admin");
  const { m } = await getI18n();
  const t = m.admin.login;
  return (
    // A dark backdrop in both modes: ink turns light in dark mode, so dark mode uses paper.
    <main className="min-h-dvh grid place-items-center bg-ink dark:bg-paper px-4 py-10">
      <div className="w-full max-w-[26rem]">
        <div className="flex flex-wrap items-center justify-between gap-3 text-paper dark:text-ink px-1 [&_:focus-visible]:outline-tag">
          <p className="flex items-center gap-2.5 font-bold display text-lg">
            <span className="w-8 h-8 rounded-full bg-tag text-on-tag grid place-items-center text-sm leading-none" aria-hidden>ب</span>
            {m.admin.brand}
            <span className="rounded-full bg-white/12 dark:bg-chip text-[0.7rem] px-2 h-5 inline-flex items-center font-medium">{m.admin.chip}</span>
          </p>
          <Preferences />
        </div>
        <div className="mt-5 panel shadow-float p-6 sm:p-8">
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-sm text-muted mt-1.5">{t.sub}</p>
          <div className="mt-7">
            <LoginForm />
          </div>
        </div>
      </div>
    </main>
  );
}
