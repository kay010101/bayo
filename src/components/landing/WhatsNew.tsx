import { DIR, HTML_LANG, LOCALES, LOCALE_NAME, type Locale } from "@/i18n/config";
import { f, money, num } from "@/i18n/format";
import type { Messages } from "@/i18n/messages";
import { CheckIcon } from "./icons";

/* eslint-disable @next/next/no-img-element */

type Props = { l: Messages["landing"]; common: Messages["common"]; locale: Locale };

/** Small illustrations only: every card's real content is its title and text, so the pictures are hidden from screen readers. */
function Card({ title, body, span, delay, children }: { title: string; body: string; span: string; delay: number; children: React.ReactNode }) {
  return (
    <article data-reveal style={{ ["--d" as string]: `${delay}s` }} className={`card p-6 md:p-7 flex flex-col gap-5 ${span}`}>
      <div>
        <h3 className="text-xl font-semibold leading-snug">{title}</h3>
        <p className="mt-1 text-ink/70">{body}</p>
      </div>
      <div className="mt-auto" aria-hidden>
        {children}
      </div>
    </article>
  );
}

/** A tiny store tile drawn in fixed light or dark colours: it shows the two modes, so it must not flip with the page. */
function ModeTile({ dark, label, locale }: { dark: boolean; label: string; locale: Locale }) {
  return (
    <div
      className="flex-1 min-w-0 rounded-[16px] p-2.5 ring-1 ring-black/5"
      style={{ background: dark ? "#121016" : "#ffffff", color: dark ? "#f3f1f7" : "#17141f" }}
    >
      <div className="relative">
        <img src={dark ? "/landing/watch.webp" : "/landing/perfume.webp"} alt="" className="w-full aspect-square object-cover rounded-[12px]" />
        <span className="tag lp-num absolute bottom-1.5 start-1.5 text-[0.7rem]">{num(dark ? 65000 : 40000, locale)}</span>
      </div>
      <div className="mt-2 text-[0.8rem] font-medium text-center">{label}</div>
    </div>
  );
}

export function WhatsNew({ l, common, locale }: Props) {
  const t = l.whatsNew;
  const steps = ["new", "confirmed", "shipped"] as const;
  return (
    <section id="new" className="mx-auto max-w-6xl px-5 pt-4 pb-20 md:pb-28 scroll-mt-24">
      <span data-reveal className="text-bayo font-semibold">{t.badge}</span>
      <h2 data-reveal className="mt-5 text-[2.1rem] sm:text-4xl md:text-[3.2rem] leading-[1.3] font-semibold max-w-3xl">
        {t.titleA} <span className="text-bayo">{t.titleB}</span>
      </h2>
      <p data-reveal className="mt-4 text-lg text-ink/70 max-w-xl">{t.lead}</p>

      <div className="mt-10 md:mt-12 grid md:grid-cols-6 gap-4">
        {/* Languages: the names exactly as each language writes itself. */}
        <Card title={t.langs.title} body={t.langs.body} span="md:col-span-4" delay={0}>
          <ul className="flex flex-wrap gap-2">
            {LOCALES.map((x) => (
              <li
                key={x}
                lang={HTML_LANG[x]}
                dir={DIR[x]}
                className={`rounded-full px-4 h-11 inline-flex items-center display text-[0.95rem] ${
                  x === locale ? "bg-bayo-solid text-white" : "bg-paper/70 ring-1 ring-line"
                }`}
              >
                {LOCALE_NAME[x]}
              </li>
            ))}
          </ul>
        </Card>

        <Card title={t.dark.title} body={t.dark.body} span="md:col-span-2" delay={0.08}>
          <div className="flex gap-2.5 rounded-[20px] bg-paper/70 p-2.5">
            <ModeTile dark={false} label={t.dark.light} locale={locale} />
            <ModeTile dark label={t.dark.dark} locale={locale} />
          </div>
        </Card>

        {/* Transfer with receipt */}
        <Card title={t.transfer.title} body={t.transfer.body} span="md:col-span-3" delay={0}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-1.5">
              {t.transfer.methods.map((x) => (
                <span key={x} className="chip bg-paper/80 ring-1 ring-line h-9 px-3.5 text-[0.9rem]">
                  {x}
                </span>
              ))}
            </div>
            <div className="ms-auto flex items-center gap-3 rounded-[14px] bg-paper/70 p-2 pe-4">
              <span className="relative w-10 h-12 rounded-[8px] bg-surface ring-1 ring-line grid content-center gap-1 px-1.5">
                <span className="h-1 rounded-full bg-line" />
                <span className="h-1 w-2/3 rounded-full bg-line" />
                <span className="h-1 rounded-full bg-line" />
                <span className="absolute -bottom-1.5 -end-1.5 w-5 h-5 rounded-full bg-ok text-white dark:text-paper grid place-items-center">
                  <CheckIcon className="w-3 h-3 stroke-[3]" />
                </span>
              </span>
              <span className="text-sm font-medium">{t.transfer.receipt}</span>
            </div>
          </div>
        </Card>

        {/* Stock */}
        <Card title={t.stock.title} body={t.stock.body} span="md:col-span-3" delay={0.08}>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 rounded-[14px] bg-paper/70 p-2 pe-3">
              <img src="/landing/sneakers.webp" alt="" className="w-11 h-12 object-cover rounded-[10px]" />
              <span className="flex-1 min-w-0 truncate text-sm font-medium">{l.products.sneakers}</span>
              <span className="chip bg-chip lp-num text-xs shrink-0">{f(t.stock.left, { n: num(2, locale) })}</span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0 rounded-[14px] bg-paper/70 p-2 pe-3">
              <img src="/landing/hoodie.webp" alt="" className="w-11 h-12 object-cover rounded-[10px] grayscale opacity-70" />
              <span className="flex-1 min-w-0 truncate text-sm text-muted">{l.products.hoodie}</span>
              <span className="chip bg-surface ring-1 ring-line text-muted shrink-0">{t.stock.soldOut}</span>
            </div>
          </div>
        </Card>

        {/* Order tracking: real status names */}
        <Card title={t.tracking.title} body={t.tracking.body} span="md:col-span-2" delay={0}>
          <ol className="grid gap-2.5">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3">
                <span
                  className={`w-7 h-7 shrink-0 rounded-full grid place-items-center ${
                    i < 2 ? "bg-ok text-white dark:text-paper" : "ring-2 ring-inset ring-bayo bg-surface"
                  }`}
                >
                  {i < 2 ? <CheckIcon className="w-4 h-4 stroke-[2.4]" /> : <span className="live-dot" />}
                </span>
                <span className={i < 2 ? "text-muted" : "font-semibold"}>{common.orderStatus[s]}</span>
              </li>
            ))}
          </ol>
        </Card>

        {/* Telegram */}
        <Card title={t.telegram.title} body={t.telegram.body} span="md:col-span-2" delay={0.08}>
          <div className="flex items-start gap-3 rounded-[14px] bg-paper/70 p-3">
            <span className="w-9 h-9 shrink-0 rounded-full bg-[#229ED9] grid place-items-center">
              <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] text-white" fill="currentColor">
                <path d="M21.4 4.1 2.9 11.2c-1.2.5-1.2 1.2 0 1.6l4.7 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.8-1.5-1.5ZM8.6 14l9.4-6-7.6 7.2-.3 3.3L8.6 14Z" />
              </svg>
            </span>
            <div className="min-w-0 text-sm leading-snug">
              <div className="font-semibold">{t.telegram.bot}</div>
              <div className="lp-num mt-0.5">{f(t.telegram.sample, { total: money(45000, locale) })}</div>
            </div>
          </div>
        </Card>

        {/* Coupons */}
        <Card title={t.coupons.title} body={t.coupons.body} span="md:col-span-2" delay={0.16}>
          <div className="flex flex-wrap items-center gap-3">
            <span dir="ltr" className="rounded-[14px] border-[1.5px] border-dashed border-bayo px-4 h-12 inline-flex items-center display font-bold tracking-wider text-bayo">
              {t.coupons.code}
            </span>
            <span className="chip bg-bayo-solid text-white">{f(t.coupons.off, { pct: num(20, locale) })}</span>
          </div>
        </Card>

        {/* Delivery labels + Excel */}
        <Card title={t.labels.title} body={t.labels.body} span="md:col-span-3" delay={0}>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[12rem] rounded-[14px] bg-surface ring-1 ring-line p-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{t.labels.label}</span>
                <span dir="ltr" className="display font-bold">#K7Q2MD</span>
              </div>
              <div className="mt-2 grid gap-1.5">
                <span className="h-1.5 w-3/4 rounded-full bg-line" />
                <span className="h-1.5 w-1/2 rounded-full bg-line" />
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-muted">{common.governorates["البصرة"] ?? "البصرة"}</span>
                <span className="tag tag-flat lp-num text-xs">{num(45000, locale)}</span>
              </div>
            </div>
            <span className="inline-flex items-center gap-2 rounded-[14px] bg-[#1D6F42] text-white px-4 h-12 font-semibold">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16" />
              </svg>
              {t.labels.excel}
            </span>
          </div>
        </Card>

        {/* Pixels: names only, no brand marks */}
        <Card title={t.pixels.title} body={t.pixels.body} span="md:col-span-3" delay={0.08}>
          <div className="flex flex-wrap gap-2">
            {["Meta Pixel", "TikTok Pixel"].map((x) => (
              <span key={x} dir="ltr" className="inline-flex items-center gap-2 rounded-full bg-paper/70 ring-1 ring-line px-4 h-11 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-ok" />
                {x}
              </span>
            ))}
          </div>
        </Card>
      </div>
    </section>
  );
}
