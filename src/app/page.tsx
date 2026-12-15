import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Preferences } from "@/components/Preferences";
import { Reveal } from "@/components/landing/Reveal";
import { wall, type WallItem } from "@/components/landing/data";
import { WhatsNew } from "@/components/landing/WhatsNew";
import { CheckIcon, PlusIcon, WhatsAppIcon } from "@/components/landing/icons";
import { getSettings } from "@/lib/platform";
import { PLAN_FEATURES } from "@/lib/plan";
import { getSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { f, money, num } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Messages } from "@/i18n/messages";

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

function WallCard({ item, locale }: { item: WallItem; locale: Locale }) {
  return (
    <figure className="relative">
      <img src={item.src} alt="" className="w-full aspect-[4/5] object-cover rounded-[22px]" loading="eager" />
      <span className="tag lp-num absolute bottom-3 start-3 text-[0.8rem]">{num(item.price, locale)}</span>
    </figure>
  );
}

function PhoneStore({ theme, l, locale }: { theme: "soft" | "boutique" | "night"; l: L; locale: Locale }) {
  const t = {
    soft: { bg: "#fff", fg: "#17141f", muted: "#6f6a7a", r: 12, accent: "#4F2BF5", accentFg: "#fff", font: "var(--font-display)", items: [0, 2, 7, 11] },
    boutique: { bg: "#fbf6f4", fg: "#2a1a1f", muted: "#7d6a6f", r: 2, accent: "#8C2F45", accentFg: "#fff", font: "var(--font-naskh)", items: [1, 8, 3, 6] },
    night: { bg: "#121016", fg: "#f3f1f7", muted: "#a49eb3", r: 18, accent: "#FFD43B", accentFg: "#121016", font: "var(--font-display)", items: [9, 5, 2, 11] },
  }[theme];
  return (
    <div
      className="rounded-[42px] bg-ink p-2.5 shadow-[0_30px_60px_-30px_rgba(28,20,51,0.55)] dark:bg-[#07050d] dark:ring-1 dark:ring-white/10 dark:shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]"
      aria-hidden
    >
      <div className="rounded-[34px] overflow-hidden flex flex-col" style={{ background: t.bg, color: t.fg }}>
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-3">
          <span className="w-7 h-7 shrink-0 rounded-full" style={{ background: t.accent }} />
          <span className="min-w-0 truncate text-lg font-bold" style={{ fontFamily: t.font }}>{l.themes[theme].store}</span>
          <span className="shrink-0 text-xs" style={{ color: t.muted }}>{l.themes.cart}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 px-3">
          {t.items.map((i) => (
            <div key={i} className="min-w-0">
              <img src={wall[i].src} alt="" className="w-full aspect-[4/5] object-cover" style={{ borderRadius: t.r }} />
              <div className="mt-1.5 truncate text-[0.72rem] leading-tight">{l.products[wall[i].id]}</div>
              <div className="lp-num mt-0.5 text-[0.72rem] font-bold">{money(wall[i].price, locale)}</div>
            </div>
          ))}
        </div>
        <div className="p-3 pt-4">
          <div className="h-11 grid place-items-center text-sm font-semibold" style={{ background: t.accent, color: t.accentFg, borderRadius: t.r + 10, fontFamily: t.font }}>
            {l.themes.order}
          </div>
        </div>
      </div>
    </div>
  );
}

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
  const cols = [0, 1, 2, 3, 4].map((c) => wall.filter((_, i) => i % 5 === c).concat(wall.filter((_, i) => (i + 2) % 5 === c)));
  const sections = [
    ["#bakam", l.nav.why],
    ["#new", l.nav.whatsNew],
    ["#themes", l.nav.themes],
    ["#pricing", l.nav.pricing],
  ] as const;
  const hoverGlass = "transition-colors duration-(--dur-fast) hover:bg-white/80 active:bg-white dark:hover:bg-white/10 dark:active:bg-white/15";
  const navLink = `px-4 h-10 grid place-items-center rounded-full ${hoverGlass}`;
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
    <div className="min-h-dvh overflow-x-clip">
      <Reveal />

      {/* ============ Floating glass nav ============ */}
      <header className="fixed top-3 inset-x-3 z-50">
        <div className="glass mx-auto max-w-6xl h-16 rounded-full ps-5 pe-2 flex items-center justify-between gap-3">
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
              <Link href="/login" className={`hidden md:inline-flex btn btn-sm ${hoverGlass}`}>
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
                className={`list-none [&::-webkit-details-marker]:hidden cursor-pointer w-11 h-11 grid place-items-center rounded-full ${hoverGlass}`}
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
        {/* ============ Hero: a living wall of Iraqi shop products ============ */}
        <section className="relative min-h-[100svh] overflow-hidden grid place-items-center px-4 pt-24 pb-12">
          <div
            className="absolute inset-0 grid grid-cols-3 md:grid-cols-5 gap-4 px-4 [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_82%,transparent)]"
            aria-hidden
          >
            {cols.map((col, c) => (
              <div key={c} className={`overflow-hidden ${c > 2 ? "hidden md:block" : ""}`}>
                <div className="mq-col" data-dir={c % 2 ? "down" : "up"} style={{ ["--dur" as string]: `${54 + c * 9}s` }}>
                  {[...col, ...col].map((item, i) => (
                    <WallCard key={i} item={item} locale={locale} />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* 720px: room for both CTAs on one line in Kurdish too (their labels are about 70% longer than Arabic). */}
          <div className="relative w-full max-w-[720px]">
            <img
              src="/landing/3d-tag.webp"
              alt=""
              aria-hidden
              className="floaty absolute -top-12 md:-top-16 -start-6 md:-start-24 w-24 md:w-40 z-10 pointer-events-none"
              style={{ ["--r" as string]: "-14deg", ["--dur" as string]: "7s" }}
            />
            <div className="glass bg-white/85 dark:bg-[rgba(27,21,48,0.9)] rounded-[28px] md:rounded-[36px] px-5 py-10 sm:px-8 md:px-14 md:py-14 text-center">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/80 dark:bg-white/[0.07] dark:ring-1 dark:ring-white/10 px-4 min-h-9 py-1 text-sm leading-snug">
                <span className="live-dot" aria-hidden />
                {l.hero.badge}
              </span>
              <h1 className="mt-6 text-[2.6rem] leading-[1.3] md:text-[4.4rem] md:leading-[1.25] font-semibold">
                {l.hero.titleA}
                <br />
                <span className="iris-text font-bold">{l.hero.titleB}</span>
              </h1>
              <p className="mt-5 md:mt-6 text-[1.05rem] sm:text-lg md:text-xl text-ink/75 max-w-[30rem] mx-auto">{l.hero.lead}</p>
              {/* Phones and small tablets: full-width stack, so long labels get the whole card and stay on one line.
                  From md: side by side and never broken mid-label; if a language is ever too long for one row they wrap as whole buttons. */}
              <div className="mt-8 flex flex-col md:flex-row md:flex-wrap items-stretch md:items-center justify-center gap-3">
                <Link
                  href={primaryHref}
                  className="btn btn-primary btn-sheen min-h-[58px] px-5 sm:px-7 text-base sm:text-lg leading-snug text-balance md:whitespace-nowrap"
                >
                  {primaryLabel}
                </Link>
                <Link
                  href="/s/demo"
                  className="btn bg-surface text-ink ring-1 ring-line min-h-[58px] px-5 sm:px-7 leading-snug text-balance md:whitespace-nowrap hover:bg-ink hover:text-paper hover:ring-ink dark:ring-white/10"
                >
                  {l.hero.demo}
                </Link>
              </div>
              <p className="mt-4 text-sm text-muted">{f(l.hero.trialNote, { days: num(days, locale) })}</p>
            </div>
          </div>
        </section>

        {/* ============ What pages sell: horizontal ribbon ============ */}
        <section aria-label={l.sellsLabel} className="py-5 overflow-hidden border-y border-line bg-white/50 dark:bg-white/[0.03]">
          <div className="mq-row" style={{ ["--dur" as string]: "45s" }}>
            {[...l.sells, ...l.sells].map((s, i) => (
              <span
                key={i}
                aria-hidden={i >= l.sells.length || undefined}
                className="shrink-0 inline-flex items-center gap-3 rounded-full bg-surface ring-1 ring-line/70 px-5 h-12 display text-[1.05rem] dark:ring-white/[0.06]"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-tag ring-[1.5px] ring-on-tag" aria-hidden />
                {s}
              </span>
            ))}
          </div>
        </section>

        {/* ============ The «بكم؟» moment ============ */}
        <section id="bakam" className="mx-auto max-w-6xl px-5 pt-20 md:pt-28 pb-4 scroll-mt-24">
          <div className="grid md:grid-cols-[1.3fr_1fr] items-center gap-6" data-watch>
            <h2
              className={`display font-bold leading-[1.15] ${locale === "ar" ? "text-[7.5rem] md:text-[13rem]" : "bakam-fit"}`}
              style={locale === "ar" ? undefined : { ["--em" as string]: STRIKE_FIT[locale].em, ["--max" as string]: STRIKE_FIT[locale].max }}
            >
              <span className="strike whitespace-nowrap">{l.bakam.word}</span>
            </h2>
            <div className="relative">
              <img
                src="/landing/3d-bubble.webp"
                alt=""
                aria-hidden
                className="floaty w-40 md:w-56 mb-4"
                style={{ ["--r" as string]: "8deg", ["--dur" as string]: "6.5s" }}
              />
              <p className="text-2xl md:text-3xl font-medium leading-snug display">
                {l.bakam.line} <span className="iris-text">{l.bakam.lineHi}</span> {l.bakam.lineEnd}
              </p>
            </div>
          </div>

          {/* chat → ready order */}
          <div className="seq mt-12 md:mt-16 grid md:grid-cols-2 gap-4">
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
            {l.features.titleA} <span className="iris-text">{l.features.titleB}</span>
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
        <section id="themes" className="py-20 md:py-28 bg-surface scroll-mt-24">
          <div className="mx-auto max-w-6xl px-5">
            <h2 data-reveal className={h2}>
              {l.themes.titleA} <span className="iris-text">{l.themes.titleB}</span>
            </h2>
            <p data-reveal className={lead}>{l.themes.lead}</p>
          </div>
          {/* Phones: one swipeable row (each mockup snaps to the centre). From sm: the three side by side. */}
          <div
            data-reveal
            className="lp-snap mt-10 md:mt-14 flex gap-5 overflow-x-auto snap-x snap-mandatory px-[11vw] pt-2 pb-12 -mb-10 sm:mb-0 sm:pb-2 sm:mx-auto sm:max-w-5xl sm:grid sm:grid-cols-3 sm:gap-8 md:gap-10 sm:overflow-visible sm:px-5 sm:pt-6"
          >
            {(["soft", "boutique", "night"] as const).map((k, i) => (
              <figure key={k} className={`w-[78vw] max-w-[320px] shrink-0 snap-center sm:w-auto sm:max-w-none ${i === 1 ? "sm:-translate-y-6" : ""}`}>
                <PhoneStore theme={k} l={l} locale={locale} />
                <figcaption className="mt-5 text-center">
                  <span className="display text-xl font-semibold">{l.themes[k].name}</span>
                  <span className="block mt-1 text-muted text-balance">{l.themes[k].desc}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* ============ Steps (a real sequence) ============ */}
        <section className={section}>
          <h2 data-reveal className={h2}>{l.steps.title}</h2>
          <ol className="mt-10 md:mt-12 grid md:grid-cols-3 gap-4">
            {l.steps.items.map((s, i) => (
              <li key={s.title} data-reveal style={{ ["--d" as string]: `${i * 0.1}s` }} className="card p-6 md:p-8 max-md:flex max-md:items-start max-md:gap-5">
                <span className="display lp-num text-5xl md:text-6xl leading-none font-semibold iris-text shrink-0" aria-hidden>{num(i + 1, locale)}</span>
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
            {l.pricing.titleA} <span className="iris-text">{l.pricing.titleB}</span>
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
              <span className="tag self-start">{l.pricing.pro.badge}</span>
              <h3 className="mt-4 text-2xl font-semibold">{l.pricing.pro.name}</h3>
              <p className="mt-1 text-white/65">{l.pricing.pro.for}</p>
              <p className="mt-8 flex flex-wrap items-baseline gap-x-2.5">
                <span className="display lp-num text-5xl sm:text-6xl leading-none font-semibold">{num(settings.price_pro, locale)}</span>
                <span className="text-white/65">{l.pricing.perMonth}</span>
              </p>
              <ul className="mt-8 mb-10 pt-8 border-t border-white/15 grid gap-3.5 text-white/90">
                {l.pricing.pro.features.map((x) => (
                  <li key={x} className="flex items-start gap-3">
                    <CheckIcon className="w-5 h-5 shrink-0 mt-[0.3rem] text-tag" />
                    <span>{f(x, planVars)}</span>
                  </li>
                ))}
              </ul>
              <Link href={primaryHref} className="btn btn-primary btn-sheen mt-auto w-full min-h-[54px]">
                {l.pricing.start}
              </Link>
            </div>
          </div>
          <p className="mt-6 text-[0.95rem] text-muted max-w-3xl">{f(l.pricing.setup, { price: money(20000, locale) })}</p>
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
