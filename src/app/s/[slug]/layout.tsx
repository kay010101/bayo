import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreBySlug } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { storeAccess } from "@/lib/platform";
import { CartLink } from "./CartLink";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const store = await getStoreBySlug((await params).slug);
  if (!store) return {};
  return { title: { default: store.name, template: `%s | ${store.name}` }, description: store.tagline || undefined };
}

function readableOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#111111" : "#ffffff";
}

export default async function StoreLayout({ children, params }: P & { children: React.ReactNode }) {
  const { slug } = await params;
  const store = await getStoreBySlug(slug);
  if (!store) notFound();

  const access = storeAccess(store);
  const paused = access.state !== "open";
  const logo = imgUrl(store.logo_image_id);
  const style = { "--accent": store.accent, "--accent-fg": readableOn(store.accent) } as React.CSSProperties;

  return (
    <div className="sf flex flex-col" data-theme={store.theme} style={style}>
      <header className="sf-line border-b">
        <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-3">
          <Link href={`/s/${slug}`} className="flex items-center gap-2.5 min-w-0">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="w-10 h-10 rounded-full object-contain bg-surface ring-1 ring-black/5" />
            ) : (
              <span className="w-10 h-10 rounded-full grid place-items-center font-bold" style={{ background: "var(--accent)", color: "var(--accent-fg)" }}>
                {store.name.slice(0, 1)}
              </span>
            )}
            <span className="sf-display text-lg font-bold truncate">{store.name}</span>
          </Link>
          {!paused && <CartLink slug={slug} />}
        </div>
      </header>

      <main className="flex-1">
        {paused ? (
          <div className="mx-auto max-w-md px-4 py-24 text-center">
            <h1 className="sf-display text-2xl font-bold">{access.state === "suspended" ? "المتجر متوقف" : "المتجر متوقف مؤقتاً"}</h1>
            <p className="sf-muted mt-2">تقدر تتواصل ويا المتجر على الواتساب لحد ما يرجع.</p>
            <a href={`https://wa.me/${store.whatsapp}`} className="sf-btn mt-6">
              راسل المتجر
            </a>
          </div>
        ) : (
          children
        )}
      </main>

      <footer className="sf-line border-t mt-16">
        <div className="mx-auto max-w-6xl px-4 py-8 flex flex-wrap items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-4">
            <a href={`https://wa.me/${store.whatsapp}`} target="_blank" rel="noopener" className="underline-offset-4 hover:underline">
              واتساب
            </a>
            {store.instagram && (
              <a href={`https://instagram.com/${store.instagram}`} target="_blank" rel="noopener" className="underline-offset-4 hover:underline" dir="ltr">
                @{store.instagram}
              </a>
            )}
          </div>
          <Link href="/" className="sf-muted hover:underline underline-offset-4">
            هذا المتجر مسوّى بـ بايو
          </Link>
        </div>
      </footer>
    </div>
  );
}
