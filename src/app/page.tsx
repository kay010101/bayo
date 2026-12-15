// Kufi for the souq and pulse theme mockups (downloaded only when one of them is shown).
import "@fontsource-variable/noto-kufi-arabic/wght.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Preferences } from "@/components/Preferences";
import { Reveal } from "@/components/landing/Reveal";
import { wall } from "@/components/landing/data";
import { WhatsNew } from "@/components/landing/WhatsNew";
import { ProductDeck } from "@/components/landing/ProductDeck";
import { CheckIcon, PlusIcon, WhatsAppIcon } from "@/components/landing/icons";
import { getSettings } from "@/lib/platform";
import { PLAN_FEATURES } from "@/lib/plan";
import { getSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { f, money, num } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Messages } from "@/i18n/messages";
import { THEMES, THEME_KEYS, readableOn, type ThemeKey } from "@/lib/store-design";

/* eslint-disable @next/next/no-img-element */

type L = Messages["landing"];

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return {
    title: { absolute: m.landing.meta.title },
    description: m.landing.meta.description,
    openGraph: { title: m.landing.meta.title, description: m.landing.meta.description },
  };
}

/**
 * The giant struck-through «بكم؟». Arabic is four letters and keeps its huge size; longer words in the other
 * languages are sized to fit their column: `em` is the word's width in ems (measured with the real fonts), `max` the cap.
 */
const STRIKE_FIT: Record<Exclude<Locale, "ar">, { em: number; max: string }> = {
  ckb: { em: 4.9, max: "8rem" },
  bad: { em: 4.75, max: "8rem" },
  en: { em: 5.6, max: "7.5rem" },
};

const KUFI = '"Noto Kufi Arabic Variable", var(--font-display)';

/**
 * Phone mockups of the storefront themes. Colours, corners and dark/light come from THEMES (store-design.ts,
 * the same swatches the storefront CSS uses); the rest is each theme's character in miniature.
 */
const MOCK: Record<ThemeKey, { muted: string; accent: string; font: string; weight: number; btnR: number; items: number[]; center?: boolean; tile?: boolean; hair?: boolean }> = {
  soft: { muted: "#6f6a7a", accent: "#4F2BF5", font: "var(--font-display)", weight: 700, btnR: 20, items: [0, 2, 7, 11] },
  boutique: { muted: "#7d6a6f", accent: "#8C2F45", font: "var(--font-naskh)", weight: 700, btnR: 12, items: [1, 8, 3, 6], center: true },
  night: { muted: "#a49eb3", accent: "#6d50ff", font: "var(--font-display)", weight: 800, btnR: 28, items: [9, 5, 2, 11] },
  souq: { muted: "#765a43", accent: "#1f5f7a", font: KUFI, weight: 700, btnR: 12, items: [4, 1, 8, 6] },
  noir: { muted: "#a99d88", accent: "#e0c68c", font: "var(--font-naskh)", weight: 500, btnR: 0, items: [9, 3, 1, 5], center: true, hair: true },
  pulse: { muted: "#57606c", accent: "#e0242f", font: KUFI, weight: 900, btnR: 999, items: [2, 11, 7, 9], tile: true },
};

/** Show the mockup of the checked theme (the radios sit in .theme-studio). Literal strings so Tailwind sees them. */
const SHOW: Record<ThemeKey, string> = {
  soft: "[.theme-studio:has([value=soft]:checked)_&]:block",
  boutique: "[.theme-studio:has([value=boutique]:checked)_&]:block",
  night: "[.theme-studio:has([value=night]:checked)_&]:block",
  souq: "[.theme-studio:has([value=souq]:checked)_&]:block",
  noir: "[.theme-studio:has([value=noir]:checked)_&]:block",
  pulse: "[.theme-studio:has([value=pulse]:checked)_&]:block",
};

function PhoneStore({ theme, l, locale }: { theme: ThemeKey; l: L; locale: Locale }) {
  const sw = THEMES.find((x) => x.key === theme)!;
  const t = MOCK[theme];
  const line = `color-mix(in srgb, ${sw.fg} 14%, transparent)`;
  return (
    <div
      className="rounded-[42px] bg-on-tag p-2.5 shadow-float dark:ring-1 dark:ring-line"
      aria-hidden
    >
      <div className="rounded-[34px] overflow-hidden flex flex-col" style={{ background: sw.bg, color: sw.fg }}>
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-3">
          <span className="w-7 h-7 shrink-0" style={{ background: t.accent, borderRadius: t.btnR === 0 ? 0 : 999 }} />
          <span className="min-w-0 truncate text-lg" style={{ fontFamily: t.font, fontWeight: t.weight }}>{l.themes[theme].store}</span>
          <span className="shrink-0 text-xs" style={{ color: t.muted }}>{l.themes.cart}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 px-3">
          {t.items.map((i) => (
            <div
              key={i}
              className={`min-w-0 ${t.center ? "text-center" : ""}`}
              style={t.tile ? { background: sw.card, borderRadius: sw.r + 4, padding: 5, boxShadow: `0 0 0 1px ${line}` } : undefined}
            >
              <img
                loading="lazy"
                src={wall[i].src}
                alt=""
                className="w-full aspect-[4/5] object-cover"
                style={{ borderRadius: sw.r, boxShadow: t.hair ? `0 0 0 1px ${line}` : undefined }}
              />
              <div className="mt-1.5 truncate text-[0.72rem] leading-tight" style={t.hair ? { fontFamily: t.font } : undefined}>
                {l.products[wall[i].id]}
              </div>
              <div className={`lp-num mt-0.5 text-[0.72rem] font-bold ${t.tile ? "inline-block px-1.5 rounded-[4px]" : ""}`} style={t.tile ? { background: sw.fg, color: sw.bg } : undefined}>
                {money(wall[i].price, locale)}
              </div>
            </div>
          ))}
        </div>
        <div className="p-3 pt-4">
          <div
            className="h-11 grid place-items-center text-sm font-semibold"
            style={{ background: t.accent, color: readableOn(t.accent), borderRadius: t.btnR, fontFamily: t.font, boxShadow: sw.dark ? `0 0 0 1px ${line}` : undefined }}
          >
            {l.themes.order}
          </div>
        </div>
      </div>
    </div>
  );
}

/** One-time done-for-you setup (first 30 products, store handed over in 24 hours), IQD. */
const SETUP_PRICE = 20000;

export default async function Home() {
  const [session, settings, { m, locale }] = await Promise.all([getSession(), getSettings(), getI18n()]);
  const l = m.landing;
  const days = settings.trial_days;
  // Pricing card numbers come from the real plan gates, so the copy can't drift from what the app enforces.
  const planVars = {
    staff: num(PLAN_FEATURES.pro.staffSeats, locale),
    ai: num(PLAN_FEATURES.pro.aiPerMonth, locale),
    aiBasic: num(PLAN_FEATURES.basic.aiPerMonth, locale),
  };
  const primaryHref = session ? "/dashboard" : "/signup";
  const primaryLabel = session ? l.hero.ctaDashboard : l.hero.ctaOpen;
  const sections = [
    ["#bakam", l.nav.why],
    ["#new", l.nav.whatsNew],
    ["#themes", l.nav.themes],
    ["#pricing", l.nav.pricing],
  ] as const;
  const navHover = "transition-colors duration-(--dur-fast) hover:bg-paper active:bg-chip";
  const navLink = `px-4 h-10 grid place-items-center rounded-full ${navHover}`;
  const menuLink = "flex items-center h-11 px-4 rounded-[14px] transition-colors duration-(--dur-fast) hover:bg-paper active:bg-chip";
  /* One rhythm for the whole page: every section title, lead and grid uses these. */
  const h2 = "text-[2.1rem] sm:text-4xl md:text-[3.2rem] leading-[1.3] font-semibold";
  const lead = "mt-4 text-lg text-ink/70 max-w-xl";
  const section = "mx-auto max-w-6xl px-5 py-20 md:py-28";
  const footLink = "inline-flex items-center gap-2 min-h-11 md:min-h-10 text-ink/75 underline-offset-4 transition-colors duration-(--dur-fast) hover:text-ink hover:underline";
  const footHead = "text-sm font-semibold text-muted";
  const support = settings.support_whatsapp.replace(/\D/g, "");
  const chatTone = ["bg-[#ffd9ec] text-[#7a1f4c]", "bg-[#d9d2ff] text-[#3a22b8]", "bg-[#ffe9c7] text-[#7a4a00]", "bg-[#cfeee0] text-[#0f5a3c]"];

  return (
    <div className="bayo-home min-h-dvh overflow-x-clip">
      <Reveal />

      {/* ============ Store navigation ============ */}
      <header className="fixed top-3 sm:top-5 inset-x-3 z-50">
        <div className="mx-auto max-w-[76rem] min-h-16 sm:min-h-[72px] rounded-full bg-surface shadow-soft ps-4 sm:ps-6 pe-2.5 flex items-center justify-between gap-1 sm:gap-3">
          <Logo />
          <nav className="hidden xl:flex items-center gap-1 text-[0.95rem]" aria-label={l.nav.label}>
            {sections.map(([h, label]) => (
              <a key={h} href={h} className={navLink}>
                {label}
              </a>
            ))}
            <Link href="/s/demo" className={navLink}>
              {l.nav.demo}
            </Link>
          </nav>
          <div className="flex items-center gap-1.5">
            <Preferences className="hidden md:flex me-1" />
            {!session && (
              <Link href="/login" className={`hidden md:inline-flex btn btn-sm ${navHover}`}>
                {l.nav.login}
              </Link>
            )}
            <Link href={primaryHref} className="btn btn-sm max-sm:px-3.5 bg-ink text-paper hover:bg-bayo-solid hover:text-white">
              {session ? (
                l.nav.dashboard
              ) : (
                <>
                  <span className="sm:hidden">{l.nav.openShort}</span>
                  <span className="hidden sm:inline">{l.nav.open}</span>
                </>
              )}
            </Link>

            {/* Below xl: section links (and, on phones, language/mode and login) live in this menu. */}
            <details data-menu className="relative xl:hidden">
              <summary
                aria-label={l.nav.menu}
                className={`list-none [&::-webkit-details-marker]:hidden cursor-pointer w-11 h-11 grid place-items-center rounded-full ${navHover}`}
              >
                <svg viewBox="0 0 24 24" aria-hidden className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </summary>
              <div className="lp-pop absolute top-full end-0 mt-3 w-[min(19rem,calc(100vw-1.5rem))] rounded-[24px] bg-surface p-2 ring-1 ring-line shadow-float">
                <nav aria-label={l.nav.label} className="grid">
                  {sections.map(([h, label]) => (
                    <a key={h} href={h} className={menuLink}>
                      {label}
                    </a>
                  ))}
                  <Link href="/s/demo" className={menuLink}>
                    {l.nav.demo}
                  </Link>
                  {!session && (
                    <Link href="/login" className={`${menuLink} md:hidden`}>
                      {l.nav.login}
                    </Link>
                  )}
                </nav>
                <div className="md:hidden mt-2 border-t border-line pt-3 px-2 pb-2">
                  <p className="text-xs text-muted mb-2">{l.nav.preferences}</p>
                  <Preferences />
                </div>
              </div>
            </details>
          </div>
        </div>
      </header>

      <main>
        <section className="store-intro mx-auto grid max-w-[76rem] items-center px-5 lg:grid-cols-2">
          <div className="min-w-0 text-center lg:text-start">
            <h1 className="store-headline font-bold tracking-tight">
              {l.hero.titleA}<br />
              <span className="relative inline-block text-bayo">
                {l.hero.titleB}
                <svg viewBox="0 0 350 24" preserveAspectRatio="none" aria-hidden className="absolute top-full inset-x-0 w-full h-[0.23em] overflow-visible rtl:-scale-x-100">
                  <path d="M2 19Q128 -5 271 6Q309 8 346 17C355 21 337 22 327 20Q202 3 5 23Q-3 23 2 19Z" fill="currentColor" />
                </svg>
              </span>
            </h1>
            <p className="mx-auto lg:ms-0 mt-7 sm:mt-10 max-w-[32rem] text-base sm:text-xl text-ink/80">{l.hero.lead}</p>
            <div className="store-actions flex flex-wrap justify-center lg:justify-start gap-2 sm:gap-3 mt-5 sm:mt-8">
              <Link href={primaryHref} className="btn btn-primary">
                {primaryLabel}
                <svg viewBox="0 0 24 24" className="size-5 shrink-0 rtl:-scale-x-100" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12h16m-7-7 7 7-7 7" />
                </svg>
              </Link>
              <Link href="/s/demo" className="btn bg-surface hover:bg-ink hover:text-paper">
                <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 11v9h16v-9M4 4h16l2 5a3.34 3.34 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.34 3.34 0 0 1 2 9zM9.5 20v-5h5v5" />
                </svg>
                {l.hero.demo}
              </Link>
            </div>
            <p className="mt-3 sm:mt-5 text-sm text-muted">{f(l.hero.trialNote, { days: num(days, locale) })}</p>
          </div>
          <ProductDeck />
        </section>

        {/* ============ The «بكم؟» moment ============ */}
        <section id="bakam" className="mx-auto max-w-[76rem] px-5 pt-8 md:pt-14 scroll-mt-24">
          <div className="relative grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-5 lg:gap-8 text-center md:text-start" data-watch>
            <h2
              className={`display font-bold leading-[1.15] tracking-tight md:text-center ${locale === "ar" ? "text-[5.5rem] md:text-[clamp(7rem,13vw,11rem)]" : "bakam-fit"}`}
              style={locale === "ar" ? undefined : { ["--em" as string]: STRIKE_FIT[locale].em, ["--max" as string]: STRIKE_FIT[locale].max }}
            >
              <span className="strike whitespace-nowrap">{l.bakam.word}</span>
            </h2>
            <img src="/landing/3d-bubble.webp" alt="" className="hidden md:block w-24 lg:w-32 rotate-12" />
            <p className="text-xl md:text-[1.45rem] lg:text-[1.85rem] font-semibold leading-snug display">
              {l.bakam.line} <span className="text-bayo">{l.bakam.lineHi}</span> {l.bakam.lineEnd}
            </p>
          </div>

          {/* chat → ready order */}
          <div className="seq mt-7 md:mt-10 grid md:grid-cols-2 gap-4">
            <div className="card p-6 md:p-8 flex flex-col">
              <h3 className="text-sm text-muted font-normal" style={{ fontFamily: "var(--font-sans)" }}>{l.bakam.beforeTitle}</h3>
              <div className="mt-5 grid gap-3">
                {["noor.k", "ali_92", "zahraa", "mustafa.h"].map((who, i) => (
                  <div key={who} data-step style={{ ["--i" as string]: i }} className={`flex items-end gap-2 ${i % 2 ? "flex-row-reverse" : ""}`}>
                    <span aria-hidden className={`w-8 h-8 shrink-0 rounded-full grid place-items-center text-xs font-semibold uppercase ${chatTone[i]}`}>
                      {who[0]}
                    </span>
                    <div className="max-w-[78%] rounded-[20px] bg-paper px-4 py-2.5">
                      <div className="text-[0.72rem] text-muted text-start" dir="ltr">@{who}</div>
                      <div className="font-medium leading-snug">{l.bakam.chats[i]}</div>
                    </div>
                  </div>
                ))}
              </div>
              <p data-step style={{ ["--i" as string]: 4 }} className="mt-auto pt-6 text-sm text-muted text-center">
                {l.bakam.lost}
              </p>
            </div>

            <div className="card p-6 md:p-8 iris-bg flex flex-col">
              <h3 className="text-sm text-ink/70 font-normal" style={{ fontFamily: "var(--font-sans)" }}>{l.bakam.afterTitle}</h3>
              <div className="mt-5 grid gap-3">
                <div data-step style={{ ["--i" as string]: 1 }} className="flex items-center gap-3 rounded-[20px] bg-surface p-3 shadow-soft">
                  <img src="/landing/sneakers.webp" alt="" className="w-14 h-16 shrink-0 object-cover rounded-[12px]" />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium leading-snug">{l.bakam.item}</div>
                    <div className="text-sm text-muted">{l.bakam.itemNote}</div>
                  </div>
                  <span className="tag lp-num text-sm shrink-0">{num(38000, locale)}</span>
                </div>
                <div
                  data-step
                  style={{ ["--i" as string]: 2 }}
                  className="lp-num rounded-[20px] bg-[#dcf8c6] dark:bg-[#005c4b] p-4 text-[0.92rem] leading-relaxed shadow-soft"
                >
                  <div className="font-semibold">{l.bakam.wa.title}</div>
                  <div>{f(l.bakam.wa.orderNo, { code: "K7Q2MD" })}</div>
                  <div className="mt-2">{f(l.bakam.wa.line, { total: money(38000, locale) })}</div>
                  <div>{f(l.bakam.wa.delivery, { fee: money(7000, locale) })}</div>
                  <div className="font-semibold">{f(l.bakam.wa.total, { total: money(45000, locale) })}</div>
                  <div className="mt-2 text-ink/70">{l.bakam.wa.details}</div>
                </div>
              </div>
              <p data-step style={{ ["--i" as string]: 3 }} className="mt-auto pt-6 text-sm text-ink/70 text-center">
                {l.bakam.done}
              </p>
            </div>
          </div>
        </section>

        {/* ============ Bento: what's inside ============ */}
        <section className={section}>
          <h2 data-reveal className={`${h2} max-w-3xl`}>
            {l.features.titleA} <span className="text-bayo">{l.features.titleB}</span>
          </h2>
          <div className="mt-10 md:mt-12 grid md:grid-cols-6 gap-4">
            {/* payments */}
            <article data-reveal className="card p-6 md:p-7 md:col-span-3 md:row-span-2 flex flex-col">
              <h3 className="text-xl md:text-2xl font-semibold leading-snug">{l.features.pay.title}</h3>
              <p className="mt-2 text-ink/70">{l.features.pay.body}</p>
              <div className="mt-auto pt-8 grid gap-3" aria-hidden>
                <div className="flex items-center gap-3 rounded-[20px] ring-2 ring-bayo bg-surface p-4 min-h-14">
                  <span className="w-5 h-5 shrink-0 rounded-full border-[6px] border-bayo" />
                  <span className="font-semibold">{l.features.pay.cod}</span>
                  <CheckIcon className="ms-auto w-5 h-5 text-bayo" />
                </div>
                <div className="flex flex-wrap items-center gap-3 rounded-[20px] ring-1 ring-line bg-paper/60 p-4 min-h-14">
                  <span className="w-5 h-5 shrink-0 rounded-full ring-2 ring-inset ring-line bg-surface" />
                  <span className="font-semibold">{l.features.pay.online}</span>
                  <span className="ms-auto flex flex-wrap gap-1.5">
                    {l.features.pay.methods.map((c) => (
                      <span key={c} className="chip bg-surface">{c}</span>
                    ))}
                  </span>
                </div>
                <div className="flex items-center gap-3 rounded-[20px] ring-1 ring-line bg-paper/60 p-4 min-h-14">
                  <span className="w-5 h-5 shrink-0 rounded-full ring-2 ring-inset ring-line bg-surface" />
                  <span className="font-semibold">{l.features.pay.transfer}</span>
                </div>
              </div>
            </article>

            {/* delivery */}
            <article data-reveal style={{ ["--d" as string]: "0.08s" }} className="card p-6 md:p-7 md:col-span-3">
              <h3 className="text-xl font-semibold leading-snug">{l.features.delivery.title}</h3>
              <p className="mt-1 text-ink/70">{l.features.delivery.body}</p>
              <ul className="mt-5 grid grid-cols-2 gap-2" aria-hidden>
                {(
                  [
                    ["بغداد", 5000],
                    ["البصرة", 7000],
                    ["أربيل", 8000],
                    ["النجف", 6000],
                  ] as const
                ).map(([g, fee]) => (
                  <li key={g} className="flex items-center justify-between gap-2 rounded-[14px] bg-paper/70 px-4 h-12">
                    <span className="truncate">{m.common.governorates[g] ?? g}</span>
                    <span className="display lp-num font-semibold">{num(fee, locale)}</span>
                  </li>
                ))}
              </ul>
            </article>

            {/* bakam reply */}
            <article data-reveal style={{ ["--d" as string]: "0.16s" }} className="card p-6 md:p-7 md:col-span-3">
              <h3 className="text-xl font-semibold leading-snug">{l.features.reply.title}</h3>
              <p className="mt-1 text-ink/70">{l.features.reply.body}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3" aria-hidden>
                <div className="flex-1 min-w-[12rem] rounded-[14px] bg-paper/70 px-4 py-3 text-sm leading-relaxed">
                  {f(l.features.reply.sample, { price: money(52000, locale) })}
                </div>
                <span className="btn btn-sm btn-primary shrink-0">{l.features.reply.copy}</span>
              </div>
            </article>

            {[
              { key: "sizes", t: l.features.sizes.title, b: l.features.sizes.body, ui: (
                <div className="flex gap-2" aria-hidden>
                  {["S", "M", "L", "XL"].map((s) => (
                    <span key={s} className={`w-11 h-11 rounded-full grid place-items-center font-semibold ${s === "M" ? "bg-ink text-paper" : "ring-1 ring-line"}`}>{s}</span>
                  ))}
                </div>
              ) },
              { key: "discounts", t: l.features.discounts.title, b: l.features.discounts.body, ui: (
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2" aria-hidden>
                  <span className="display lp-num text-2xl font-bold">{num(25000, locale)}</span>
                  <s className="lp-num text-muted">{num(32000, locale)}</s>
                  <span className="chip bg-bayo-solid text-white">{f(l.features.discounts.off, { pct: num(22, locale) })}</span>
                </div>
              ) },
              { key: "mobile", t: l.features.mobile.title, b: l.features.mobile.body, ui: (
                <div className="flex gap-2" aria-hidden>
                  <img src="/landing/perfume.webp" alt="" className="w-12 h-14 object-cover rounded-[12px]" />
                  <img src="/landing/roses.webp" alt="" className="w-12 h-14 object-cover rounded-[12px]" />
                  <span className="w-12 h-14 rounded-[12px] border-[1.5px] border-dashed border-muted/50 grid place-items-center text-muted">
                    <PlusIcon className="w-5 h-5" />
                  </span>
                </div>
              ) },
            ].map((x, i) => (
              <article key={x.key} data-reveal style={{ ["--d" as string]: `${0.08 * i}s` }} className="card p-6 md:p-7 md:col-span-2 flex flex-col gap-5">
                <div>
                  <h3 className="text-xl font-semibold leading-snug">{x.t}</h3>
                  <p className="mt-1 text-ink/70">{x.b}</p>
                </div>
                <div className="mt-auto">{x.ui}</div>
              </article>
            ))}
          </div>
        </section>

        {/* ============ What's new: features added since launch ============ */}
        <WhatsNew l={l} common={m.common} locale={locale} />

        {/* ============ Themes ============ */}
        <section id="themes" className="py-12 md:py-20 bg-surface scroll-mt-24">
          <div className="theme-studio mx-auto max-w-6xl px-5 grid items-center gap-8 md:grid-cols-2">
            <div>
              <h2 className={h2}>
                {l.themes.titleA} <span className="text-bayo">{l.themes.titleB}</span>
              </h2>
              <p className={lead}>{l.themes.lead}</p>
              <fieldset className="mt-6 grid grid-cols-3 gap-2 md:grid-cols-2">
                <legend className="sr-only">{l.nav.themes}</legend>
                {THEME_KEYS.map((k) => (
                  <label key={k} className="theme-choice">
                    <input type="radio" name="theme-preview" value={k} defaultChecked={k === "soft"} className="sr-only" />
                    <span>
                      <span className="block text-base md:text-lg font-semibold">{l.themes[k].name}</span>
                      <span className="hidden md:block text-muted">{l.themes[k].desc}</span>
                    </span>
                    <span className="theme-dot" aria-hidden />
                  </label>
                ))}
              </fieldset>
            </div>
            <div className="grid place-items-center">
              {THEME_KEYS.map((k) => (
                <figure key={k} data-preview={k} className={`w-full max-w-[300px] ${SHOW[k]}`}>
                  <PhoneStore theme={k} l={l} locale={locale} />
                  <figcaption className="mt-5 text-center text-muted md:hidden">{l.themes[k].desc}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* ============ Steps (a real sequence) ============ */}
        <section className={section}>
          <h2 data-reveal className={h2}>{l.steps.title}</h2>
          <ol className="mt-10 md:mt-12 grid md:grid-cols-3 gap-4">
            {l.steps.items.map((s, i) => (
              <li key={s.title} data-reveal style={{ ["--d" as string]: `${i * 0.1}s` }} className="card p-6 md:p-8 max-md:flex max-md:items-start max-md:gap-5">
                <span className="display lp-num text-5xl md:text-6xl leading-none font-semibold text-bayo shrink-0" aria-hidden>{num(i + 1, locale)}</span>
                <div className="md:mt-6">
                  <h3 className="text-xl font-semibold leading-snug">{s.title}</h3>
                  <p className="mt-2 text-ink/70">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ============ Pricing ============ */}
        <section id="pricing" className="mx-auto max-w-6xl px-5 pt-4 pb-20 md:pb-28 scroll-mt-24">
          <h2 data-reveal className={h2}>
            {l.pricing.titleA} <span className="text-bayo">{l.pricing.titleB}</span>
          </h2>
          <p data-reveal className={`${lead} max-w-2xl`}>{f(l.pricing.lead, { days: num(days, locale) })}</p>
          <div className="mt-10 md:mt-12 grid md:grid-cols-2 gap-4">
            <div data-reveal className="card p-6 sm:p-8 md:p-10 flex flex-col">
              <h3 className="text-2xl font-semibold">{l.pricing.basic.name}</h3>
              <p className="mt-1 text-muted">{l.pricing.basic.for}</p>
              <p className="mt-8 flex flex-wrap items-baseline gap-x-2.5">
                <span className="display lp-num text-5xl sm:text-6xl leading-none font-semibold">{num(settings.price_basic, locale)}</span>
                <span className="text-muted">{l.pricing.perMonth}</span>
              </p>
              <ul className="mt-8 mb-10 pt-8 border-t border-line grid gap-3.5 text-ink/85">
                {l.pricing.basic.features.map((x) => (
                  <li key={x} className="flex items-start gap-3">
                    <CheckIcon className="w-5 h-5 shrink-0 mt-[0.3rem] text-bayo" />
                    <span>{f(x, planVars)}</span>
                  </li>
                ))}
              </ul>
              <Link href={primaryHref} className="btn btn-quiet bg-paper mt-auto w-full min-h-[54px] hover:bg-ink hover:text-paper">
                {l.pricing.start}
              </Link>
            </div>
            <div
              data-reveal
              style={{ ["--d" as string]: "0.1s" }}
              className="relative card p-6 sm:p-8 md:p-10 bg-ink text-white flex flex-col overflow-hidden dark:bg-[#231a47] dark:bg-[linear-gradient(160deg,#33246e_0%,#1d1636_75%)] dark:ring-1 dark:ring-bayo/40"
            >
              <img src="/landing/3d-bag.webp" alt="" aria-hidden className="floaty absolute -top-4 -end-4 w-32 md:w-40 opacity-95 pointer-events-none" style={{ ["--r" as string]: "10deg" }} />
              <span className="self-start rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">{l.pricing.pro.badge}</span>
              <h3 className="mt-4 text-2xl font-semibold">{l.pricing.pro.name}</h3>
              <p className="mt-1 text-white/65">{l.pricing.pro.for}</p>
              <p className="mt-8 flex flex-wrap items-baseline gap-x-2.5">
                <span className="display lp-num text-5xl sm:text-6xl leading-none font-semibold">{num(settings.price_pro, locale)}</span>
                <span className="text-white/65">{l.pricing.perMonth}</span>
              </p>
              <ul className="mt-8 mb-10 pt-8 border-t border-white/15 grid gap-3.5 text-white/90">
                {l.pricing.pro.features.map((x) => (
                  <li key={x} className="flex items-start gap-3">
                    <CheckIcon className="w-5 h-5 shrink-0 mt-[0.3rem] text-white" />
                    <span>{f(x, planVars)}</span>
                  </li>
                ))}
              </ul>
              <Link href={primaryHref} className="btn btn-primary btn-sheen mt-auto w-full min-h-[54px]">
                {l.pricing.start}
              </Link>
            </div>
          </div>
          {/* Done-for-you setup: says what it is and gives one way to ask for it (WhatsApp to Bayo support, or signing up
              when no support number is set in the admin settings). */}
          <div data-reveal className="mt-6 card rounded-[20px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
            <p className="text-[0.95rem] text-ink/80 text-pretty flex-1">
              {f(l.pricing.setup, { price: money(SETUP_PRICE, locale) })}
              {!support && <span className="block mt-1 text-sm text-muted">{l.pricing.setupLater}</span>}
            </p>
            {support ? (
              <a
                href={`https://wa.me/${support}?text=${encodeURIComponent(f(l.pricing.setupMessage, { price: money(SETUP_PRICE, locale) }))}`}
                target="_blank"
                rel="noopener"
                className="btn btn-quiet bg-paper shrink-0 min-h-12 hover:bg-ink hover:text-paper"
              >
                <WhatsAppIcon className="w-5 h-5 shrink-0 text-ok" />
                {l.pricing.setupCta}
              </a>
            ) : (
              <Link href={primaryHref} className="btn btn-quiet bg-paper shrink-0 min-h-12 hover:bg-ink hover:text-paper">
                {l.pricing.start}
              </Link>
            )}
          </div>
        </section>

        {/* ============ FAQ ============ */}
        <section id="faq" className="mx-auto max-w-3xl px-5 pb-20 md:pb-28 scroll-mt-24">
          <h2 data-reveal className="text-[2.1rem] sm:text-4xl leading-[1.3] font-semibold">{l.faq.title}</h2>
          <div className="mt-8 grid gap-3">
            {l.faq.items.map((x) => (
              <details key={x.q} className="lp-faq group card rounded-[20px] transition-shadow duration-(--dur-base) hover:shadow-lift open:shadow-lift">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center justify-between gap-4 min-h-16 px-5 py-3 sm:px-6 rounded-[20px] text-[1.05rem] sm:text-lg font-semibold leading-snug">
                  {x.q}
                  <span
                    aria-hidden
                    className="w-9 h-9 shrink-0 rounded-full bg-paper grid place-items-center transition-[transform,background-color,color] duration-(--dur-base) ease-(--ease-soft) group-hover:bg-chip group-open:rotate-45 group-open:bg-ink group-open:text-paper"
                  >
                    <PlusIcon className="w-[18px] h-[18px]" />
                  </span>
                </summary>
                <p className="lp-pop px-5 pb-5 sm:px-6 sm:pb-6 text-ink/75 max-w-[60ch]">{x.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ============ Final CTA ============ */}
        <section className="mx-auto max-w-6xl px-5 pb-20 md:pb-28">
          <div data-reveal className="relative iris-bg rounded-[28px] md:rounded-[40px] px-5 pt-20 pb-24 sm:px-8 sm:py-16 md:px-16 md:py-24 text-center overflow-hidden">
            <img src="/landing/3d-tag.webp" alt="" aria-hidden className="floaty absolute top-4 start-3 md:top-6 md:start-16 w-16 sm:w-24 md:w-36 pointer-events-none" style={{ ["--r" as string]: "-18deg" }} />
            <img src="/landing/3d-bubble.webp" alt="" aria-hidden className="floaty absolute bottom-4 end-3 md:bottom-6 md:end-16 w-16 sm:w-24 md:w-36 pointer-events-none" style={{ ["--r" as string]: "10deg", ["--delay" as string]: "-2s" }} />
            <h2 className="relative text-[2.1rem] sm:text-4xl md:text-[3.6rem] leading-[1.3] font-semibold">
              {l.cta.titleA}
              <br />
              <span className="iris-text font-semibold">{l.cta.titleB}</span>
            </h2>
            <p className="relative mt-4 text-lg text-ink/70">{f(l.cta.note, { days: num(days, locale) })}</p>
            <Link
              href={primaryHref}
              className="relative btn btn-primary btn-sheen min-h-[58px] mt-8 px-5 text-base leading-snug text-balance max-sm:w-full sm:px-9 sm:text-lg sm:whitespace-nowrap"
            >
              {primaryLabel}
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white/50 dark:bg-white/[0.03]">
        <div className="mx-auto max-w-6xl px-5 pt-14 pb-8 md:pt-16">
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-[1.5fr_1fr_1fr_1fr] md:gap-x-10">
            <div className="col-span-2 md:col-span-1">
              <Logo />
              <p className="mt-4 max-w-xs text-ink/70">{l.footer.about}</p>
              <p className="mt-6 mb-2 text-xs text-muted">{l.nav.preferences}</p>
              <Preferences />
            </div>

            <nav aria-label={l.footer.product}>
              <h2 className={footHead} style={{ fontFamily: "var(--font-sans)" }}>{l.footer.product}</h2>
              <ul className="mt-3 grid">
                {sections.map(([h, label]) => (
                  <li key={h}>
                    <a href={h} className={footLink}>{label}</a>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label={l.footer.account}>
              <h2 className={footHead} style={{ fontFamily: "var(--font-sans)" }}>{l.footer.account}</h2>
              <ul className="mt-3 grid">
                <li>
                  <Link href={primaryHref} className={footLink}>{session ? l.nav.dashboard : l.nav.open}</Link>
                </li>
                {!session && (
                  <li>
                    <Link href="/login" className={footLink}>{l.nav.login}</Link>
                  </li>
                )}
                <li>
                  <Link href="/s/demo" className={footLink}>{l.nav.demo}</Link>
                </li>
              </ul>
            </nav>

            <nav aria-label={l.footer.help} className="col-span-2 md:col-span-1">
              <h2 className={footHead} style={{ fontFamily: "var(--font-sans)" }}>{l.footer.help}</h2>
              <ul className="mt-3 grid">
                <li>
                  <a href="#faq" className={footLink}>{l.faq.title}</a>
                </li>
                {support && (
                  <li>
                    <a href={`https://wa.me/${support}`} target="_blank" rel="noopener" className={footLink}>
                      <WhatsAppIcon className="w-[18px] h-[18px] shrink-0 text-ok" />
                      {l.footer.whatsapp}
                    </a>
                  </li>
                )}
              </ul>
            </nav>
          </div>

          <div className="mt-12 pt-6 border-t border-line flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-muted">
            <p>{f(l.footer.copyright, { year: String(new Date().getFullYear()) })}</p>
            <p>{l.footer.made}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
