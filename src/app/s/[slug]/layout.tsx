import type { Metadata } from "next";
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
import { CartLink } from "./CartLink";
import { Beacon } from "./_ui/Beacon";
import { Pixels } from "./_ui/Pixels";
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

function readableOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#111111" : "#ffffff";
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
  const style = { "--accent": store.accent, "--accent-fg": readableOn(store.accent) } as React.CSSProperties;

  return (
    <I18nProvider locale={locale} messages={storeMessages(locale)}>
      <div
        className="sf flex flex-col"
        data-theme={store.theme}
        data-mode={store.allow_dark ? undefined : "light"}
        data-locale={locale}
        lang={HTML_LANG[locale]}
        dir={DIR[locale]}
        style={style}
      >
        <header className="sf-line border-b">
          <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-3">
            <Link href={`/s/${slug}`} className="flex items-center gap-2.5 min-w-0" aria-label={f(t.header.home, { store: store.name })}>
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
                <span className="w-10 h-10 shrink-0 rounded-full grid place-items-center font-bold" style={{ background: "var(--accent)", color: "var(--accent-fg)" }} aria-hidden>
                  {store.name.slice(0, 1)}
                </span>
              )}
              <span className="sf-display text-lg font-bold truncate">{store.name}</span>
            </Link>
            <div className="flex items-center gap-2 shrink-0">
              <LangSwitcher options={storeLanguages(store)} className="max-sm:[&_select]:w-28" />
              {store.allow_dark && <ModeToggle />}
              {!paused && <CartLink slug={slug} />}
              {!paused && <Beacon slug={slug} />}
            </div>
          </div>
        </header>
        {/* Before <main>, so the pixel snippets run before the page's own events (those wait otherwise). */}
        {!paused && <Pixels meta={store.meta_pixel_id} tiktok={store.tiktok_pixel_id} />}

        <main className="flex-1">
          {paused ? (
            <div className="mx-auto max-w-md px-4 py-24 text-center">
              <h1 className="sf-display text-2xl font-bold">{access.state === "suspended" ? t.paused.suspended : t.paused.title}</h1>
              <p className="sf-muted mt-2">{t.paused.body}</p>
              <a href={`https://wa.me/${store.whatsapp}`} className="sf-btn mt-6">
                {t.paused.contact}
              </a>
            </div>
          ) : (
            children
          )}
        </main>

        {/* Pages keep a WhatsApp button (and, on phones, a buy/checkout bar) fixed at the bottom: leave room for it. */}
        <footer className="sf-line border-t mt-16 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-16">
          <div className="mx-auto max-w-6xl px-4 py-8 flex flex-wrap items-center justify-between gap-4 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a href={`https://wa.me/${store.whatsapp}`} target="_blank" rel="noopener" className="underline-offset-4 hover:underline">
                {t.footer.whatsapp}
              </a>
              <Link href={`/s/${slug}/track`} className="underline-offset-4 hover:underline">
                {t.track.link}
              </Link>
              {store.instagram && (
                <a href={`https://instagram.com/${store.instagram}`} target="_blank" rel="noopener" className="underline-offset-4 hover:underline" dir="ltr">
                  @{store.instagram}
                </a>
              )}
            </div>
            {/* Pro (and trial) stores hide the "made with Bayo" line. */}
            {!planFeatures(store).hideBranding && (
              <Link href="/" className="sf-muted hover:underline underline-offset-4">
                {t.footer.madeWith}
              </Link>
            )}
          </div>
        </footer>
      </div>
    </I18nProvider>
  );
}
