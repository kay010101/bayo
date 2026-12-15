import "@fontsource-variable/noto-kufi-arabic/wght.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LangSwitcher, ModeToggle } from "@/components/Preferences";
import { I18nProvider } from "@/i18n/client";
import { DIR, HTML_LANG, type Locale } from "@/i18n/config";
import { f } from "@/i18n/format";
import { messagesFor, type Messages } from "@/i18n/messages";
import { imgUrl } from "@/lib/img";
import { OG_SIZE, ogImageUrl } from "@/lib/og/url";
import { storeAccess } from "@/lib/platform";
import { planFeatures } from "@/lib/plan";
import { designAttrs, designStyle, parseDesign } from "@/lib/store-design";
import { CartLink } from "./CartLink";
import { isDarkAccent } from "./_ui/accent";
import { Beacon } from "./_ui/Beacon";
import { DesignPreview } from "./_ui/DesignPreview";
import { InstagramIcon, PauseIcon, PinIcon, WhatsAppIcon } from "./_ui/icons";
import { Pixels } from "./_ui/Pixels";
import { SkipLink } from "./_ui/SkipLink";
import { loadStore, storeI18n, storeLanguages } from "./store";

type P = { params: Promise<{ slug: string }> };

const OG_LOCALE: Record<Locale, string> = { ar: "ar_IQ", ckb: "ckb_IQ", bad: "kmr_IQ", en: "en_US" };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const store = await loadStore((await params).slug);
  if (!store) return {};
  const { locale } = await storeI18n(store);
  // Store share card (logo, name, a few products), see src/app/og. Product pages set their own.
  const card = {
    url: ogImageUrl("s", store.slug, [store.name, store.tagline, store.logo_image_id, store.accent, store.default_lang, store.plan, storeAccess(store).state]),
    ...OG_SIZE,
    alt: store.name,
  };
  return {
    title: { default: store.name, template: `%s | ${store.name}` },
    description: store.tagline || undefined,
    openGraph: { locale: OG_LOCALE[locale], siteName: store.name, images: [card] },
    twitter: { card: "summary_large_image", images: [card.url] },
  };
}

/**
 * Client components under /s/* (cart, checkout, product buy box, language and mode switchers) only read
 * m.common and m.store. Sending just those keeps the dashboard/admin/landing copy out of the page payload
 * when the store's language differs from the site's (same-language objects are deduplicated anyway).
 */
function storeMessages(locale: Locale): Messages {
  const all = messagesFor(locale);
  return { common: all.common, store: all.store } as Messages;
}

export default async function StoreLayout({ children, params }: P & { children: React.ReactNode }) {
  const { slug } = await params;
  const store = await loadStore(slug);
  if (!store) notFound();

  const { locale, m } = await storeI18n(store);
  const t = m.store;
  const access = storeAccess(store);
  const paused = access.state !== "open";
  const logo = imgUrl(store.logo_image_id, 160);
  // Theme, accent and design options all become data attributes / CSS variables on the root (see store-design.ts),
  // so the design editor's live preview can restyle the page without a reload.
  const design = parseDesign(store.design);

  return (
    <I18nProvider locale={locale} messages={storeMessages(locale)}>
      <div
        className="sf flex flex-col"
        {...designAttrs(store.theme, store.accent, design)}
        // Near-black accent: storefront.css lightens accent fills on dark pages (see _ui/accent.ts).
        data-accent-dark={isDarkAccent(store.accent) ? "" : undefined}
        data-mode={store.allow_dark ? undefined : "light"}
        data-locale={locale}
        lang={HTML_LANG[locale]}
        dir={DIR[locale]}
        style={designStyle(store.accent) as React.CSSProperties}
      >
        <Suspense fallback={null}>
          <DesignPreview slug={slug} />
        </Suspense>
        {!paused && <SkipLink slug={slug} toProducts={m.common.skip.products} toContent={m.common.skip.content} />}
        <header className="sf-header sf-line border-b">
          <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-3">
            <Link href={`/s/${slug}`} className="flex items-center gap-3 min-w-0 rounded-full" aria-label={f(t.header.home, { store: store.name })}>
              {logo ? (
                // A white plate keeps dark logos visible in dark mode too.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo}
                  alt=""
                  width={40}
                  height={40}
                  decoding="async"
                  className="w-10 h-10 shrink-0 rounded-full object-contain bg-white ring-1 ring-black/5"
                />
              ) : (
                <span
                  className="w-10 h-10 shrink-0 rounded-full grid place-items-center font-bold"
                  style={{ background: "var(--accent)", color: "var(--accent-fg)", boxShadow: "0 0 0 1px var(--sf-btn-edge)" }}
                  aria-hidden
                >
                  {store.name.slice(0, 1)}
                </span>
              )}
              <span className="sf-display text-lg font-bold leading-tight truncate">{store.name}</span>
            </Link>
            <div className="sf-hctl flex items-center gap-1.5 sm:gap-2 shrink-0">
              <LangSwitcher options={storeLanguages(store)} className="max-sm:[&_select]:w-28" />
              {store.allow_dark && <ModeToggle />}
              {!paused && <CartLink slug={slug} />}
              {!paused && <Beacon slug={slug} />}
            </div>
          </div>
        </header>
        {/* Before <main>, so the pixel snippets run before the page's own events (those wait otherwise). */}
        {!paused && <Pixels meta={store.meta_pixel_id} tiktok={store.tiktok_pixel_id} />}

        <main id="sf-main" tabIndex={-1} className="sf-skip-target flex-1">
          {paused ? (
            <div className="mx-auto max-w-md px-4 py-16 md:py-24">
              <div className="sf-card px-6 py-12 text-center grid justify-items-center">
                <span className="sf-icon-well" aria-hidden>
                  <PauseIcon className="w-7 h-7" />
                </span>
                <h1 className="sf-display mt-5 text-2xl font-bold text-balance">{access.state === "suspended" ? t.paused.suspended : t.paused.title}</h1>
                <p className="sf-muted mt-2 max-w-xs text-pretty">{t.paused.body}</p>
                <a href={`https://wa.me/${store.whatsapp}`} target="_blank" rel="noopener" className="sf-btn sf-wa mt-7 w-full sm:w-auto">
                  <WhatsAppIcon />
                  {t.paused.contact}
                </a>
              </div>
            </div>
          ) : (
            children
          )}
        </main>

        {/* Pages keep a WhatsApp button (and, on phones, a buy/checkout bar) fixed at the bottom: leave room for it. */}
        <footer className="sf-line border-t mt-20 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-10">
          <div className="mx-auto max-w-6xl px-4 pt-10 grid gap-6 md:grid-cols-[1fr_auto] md:items-start">
            <div className="min-w-0">
              <p className="sf-display text-lg font-bold leading-tight">{store.name}</p>
              {store.tagline && <p className="sf-muted mt-1 text-sm max-w-sm text-pretty">{store.tagline}</p>}
            </div>
            <nav aria-label={store.name} className="text-sm">
              <ul className="flex flex-wrap items-center gap-x-6 gap-y-1">
                <li>
                  <a href={`https://wa.me/${store.whatsapp}`} target="_blank" rel="noopener" className="sf-foot-link">
                    <WhatsAppIcon className="" />
                    {t.footer.whatsapp}
                  </a>
                </li>
                {store.instagram && (
                  <li>
                    <a href={`https://instagram.com/${store.instagram}`} target="_blank" rel="noopener" className="sf-foot-link">
                      <InstagramIcon className="" />
                      <span dir="ltr">@{store.instagram}</span>
                    </a>
                  </li>
                )}
                {!paused && (
                  <li>
                    <Link href={`/s/${slug}/track`} className="sf-foot-link">
                      <PinIcon className="" />
                      {t.track.link}
                    </Link>
                  </li>
                )}
              </ul>
            </nav>
          </div>
          {/* Pro (and trial) stores hide the "made with Bayo" line. */}
          {!planFeatures(store).hideBranding && (
            <div className="mx-auto max-w-6xl px-4 mt-8">
              <p className="sf-line border-t pt-5 text-xs">
                <Link href="/" className="sf-muted sf-link">
                  {t.footer.madeWith}
                </Link>
              </p>
            </div>
          )}
        </footer>
      </div>
    </I18nProvider>
  );
}
