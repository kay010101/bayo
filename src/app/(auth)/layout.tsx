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
    <div className="min-h-dvh grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-5 pt-5 pb-10 sm:px-10 sm:pt-7">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Logo />
          <Preferences />
        </header>
        <main className="flex-1 grid place-items-center py-10 sm:py-14">
          <div className="w-full max-w-[420px]">{children}</div>
        </main>
      </div>
      {/* Stays a dark panel in both modes: ink flips to light in dark mode, so dark mode uses surface.
          It holds still while a long form scrolls. */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-dvh flex-col justify-between gap-10 bg-ink text-paper dark:bg-surface dark:text-ink dark:border-s dark:border-line p-12 xl:p-16 relative overflow-hidden isolate">
        {/* One soft violet light from the top corner, so the panel is not a flat slab. Decoration only. */}
        <div
          aria-hidden
          className="absolute -z-10 -top-40 -end-40 w-[36rem] h-[36rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-bayo-solid)_55%,transparent),transparent)] opacity-60"
        />
        {/* The struck-through questions are a picture of the problem; the pitch below says it in words. */}
        <div className="flex flex-col items-start gap-3" aria-hidden>
          {t.bubbles.map((b, i) => (
            <span
              key={b}
              className="rounded-[20px] rounded-es-[6px] bg-white/10 dark:bg-chip ring-1 ring-white/10 dark:ring-line px-5 py-2.5 display text-xl line-through decoration-tag decoration-2"
              style={{ marginInlineStart: i * 36 }}
            >
              {b}
            </span>
          ))}
        </div>
        <div>
          <p className="display text-[2.25rem] xl:text-[2.6rem] leading-[1.25] font-bold max-w-[20ch]">{t.pitch}</p>
          <span className="tag mt-7 text-lg">{f(t.price, { price: money(settings.price_basic, locale) })}</span>
        </div>
      </aside>
    </div>
  );
}
