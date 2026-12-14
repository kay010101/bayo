import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { Preferences } from "@/components/Preferences";
import { f, money } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { getSettings } from "@/lib/platform";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: { default: m.auth.meta.brand, template: `%s | ${m.auth.meta.brand}` } };
}

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const [settings, { m, locale }] = await Promise.all([getSettings(), getI18n()]);
  const t = m.auth.side;
  return (
    <div className="min-h-dvh grid lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Logo />
          <Preferences />
        </header>
        <main className="flex-1 grid place-items-center py-10">
          <div className="w-full max-w-[420px]">{children}</div>
        </main>
      </div>
      {/* Stays a dark panel in both modes: ink flips to light in dark mode, so dark mode uses surface. */}
      <aside
        className="hidden lg:flex flex-col justify-end bg-ink text-paper dark:bg-surface dark:text-ink dark:border-s dark:border-line p-14 relative overflow-hidden"
      >
        {/* The struck-through questions are a picture of the problem; the pitch below says it in words. */}
        <div className="absolute top-16 start-14 flex flex-col gap-3 opacity-90" aria-hidden>
          {t.bubbles.map((b, i) => (
            <span
              key={b}
              className="self-start rounded-[22px] bg-white/10 px-5 py-2.5 display text-xl line-through decoration-tag decoration-2"
              style={{ marginInlineStart: i * 40 }}
            >
              {b}
            </span>
          ))}
        </div>
        <p className="display text-[2.4rem] leading-tight font-bold max-w-md">{t.pitch}</p>
        <span className="tag mt-6 self-start text-lg">{f(t.price, { price: money(settings.price_basic, locale) })}</span>
      </aside>
    </div>
  );
}
