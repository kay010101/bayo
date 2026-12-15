"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Spinner } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { DESIGN_MESSAGE, THEMES, type DesignMessage, type ThemeKey } from "@/lib/store-design";
import { Icon } from "../_ui/kit";
import type { Look } from "./DesignEditor";
import { themeOf } from "./presets";

/** The storefront is laid out for a 390px wide phone; the frame scales it down to fit. */
const PHONE_W = 390;
/** What the store page sends once it listens (and again after every reload or navigation inside the frame). */
const READY = "bayo:design-ready";

type Page = "home" | "product" | "cart";

export type PreviewHandle = {
  /** Reload the store page in the frame (after a server-side change such as a new cover photo). */
  reload: () => void;
};

/**
 * Live preview: the real storefront in a same-origin iframe (`?design-preview=1`). Every change in the editor is
 * posted to it as a DesignMessage (target origin = our own origin); the store page applies it with applyDesign().
 * The store page announces itself with {type:"bayo:design-ready"} after each load, and we answer with the full state.
 *
 * Desktop (lg+): a sticky phone frame beside the controls. Phones: a full-screen sheet (opened from the save bar)
 * with the same frame, a quick theme switcher and the save button, so the merchant can try looks while seeing them.
 */
export const Preview = forwardRef<
  PreviewHandle,
  {
    look: Look;
    slug: string;
    storeName: string;
    productId: string | null;
    /** Phones only: the sheet is open. */
    open: boolean;
    onClose: () => void;
    /** Phones only: theme switcher + save inside the sheet. */
    onTheme: (theme: ThemeKey) => void;
    saveButton: React.ReactNode;
    isLarge: boolean;
  }
>(function Preview({ look, slug, storeName, productId, open, onClose, onTheme, saveButton, isLarge }, ref) {
  const { m } = useI18n();
  const t = m.merchant.design;
  const frameRef = useRef<HTMLIFrameElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lookRef = useRef(look);
  const [box, setBox] = useState({ w: PHONE_W, h: 760 });
  const [loading, setLoading] = useState(true);
  const [at, setAt] = useState<Page | null>("home");

  const base = `/s/${slug}`;
  const urls: Record<Page, string | null> = {
    home: `${base}?design-preview=1`,
    product: productId ? `${base}/p/${productId}?design-preview=1` : null,
    cart: `${base}/cart?design-preview=1`,
  };

  /** Send the editor's whole state to the store page (if it is ours and loaded). */
  const post = useCallback(() => {
    const w = frameRef.current?.contentWindow;
    if (!w) return;
    const msg: DesignMessage = { type: DESIGN_MESSAGE, theme: lookRef.current.theme, accent: lookRef.current.accent, design: lookRef.current.design };
    w.postMessage(msg, window.location.origin);
  }, []);

  // Every control change: post the full state.
  useEffect(() => {
    lookRef.current = look;
    post();
  }, [look, post]);

  // The handshake: answer every "ready" from our own frame (first load, reloads, navigations inside it).
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      if ((e.data as { type?: unknown } | null)?.type === READY) {
        setLoading(false);
        post();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [post]);

  // Scale the 390px page to the screen's width; the page is as tall as the screen allows at that scale.
  useEffect(() => {
    const el = screenRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setBox({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(1, box.w / PHONE_W);

  /** After each load: which page is showing (the merchant may tap links inside), and a spinner when it leaves. */
  const onLoad = useCallback(() => {
    setLoading(false);
    post(); // in case the page listens already but its "ready" came before ours was attached
    try {
      const w = frameRef.current?.contentWindow;
      const path = w?.location.pathname ?? "";
      setAt(path === base || path === `${base}/` ? "home" : path.startsWith(`${base}/p/`) ? "product" : path === `${base}/cart` ? "cart" : null);
      w?.addEventListener("pagehide", () => setLoading(true), { once: true });
    } catch {
      setAt(null);
    }
  }, [base, post]);

  // The first load can finish before React attaches onLoad (the iframe starts loading with the server HTML).
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const doc = frameRef.current?.contentDocument;
      if (doc && doc.readyState === "complete" && doc.URL !== "about:blank") onLoad();
    });
    return () => cancelAnimationFrame(id);
  }, [onLoad]);

  const go = (page: Page) => {
    const url = urls[page];
    const w = frameRef.current?.contentWindow;
    if (!url || !w) return;
    setAt(page);
    setLoading(true);
    // replace(): page switches inside the preview don't pile up in the browser's back history.
    w.location.replace(url);
  };

  useImperativeHandle(ref, () => ({
    reload: () => {
      setLoading(true);
      frameRef.current?.contentWindow?.location.reload();
    },
  }));

  // Phones: the sheet is a modal dialog (focus in, Escape closes, page behind does not scroll).
  const sheet = open && !isLarge;
  useEffect(() => {
    if (!sheet) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [sheet, onClose]);

  const pages: { key: Page; label: string }[] = [
    { key: "home", label: t.preview.home },
    { key: "product", label: t.preview.product },
    { key: "cart", label: t.preview.cart },
  ];

  return (
    <aside
      aria-labelledby="design-preview-title"
      role={sheet ? "dialog" : undefined}
      aria-modal={sheet ? true : undefined}
      className={`lg:sticky lg:top-24 lg:self-start lg:grid lg:gap-3 max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:bg-paper max-lg:flex-col ${
        open ? "max-lg:flex" : "max-lg:hidden"
      }`}
    >
      {/* Phones: a top bar with the way back. */}
      <div className="lg:hidden flex items-center gap-2 px-3 h-14 shrink-0 border-b border-line bg-surface">
        <button ref={closeRef} type="button" onClick={onClose} className="btn btn-sm btn-quiet min-h-11 -ms-1">
          <Icon name="back" flip />
          {t.preview.close}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 max-lg:px-3 max-lg:pt-3">
        <h2 id="design-preview-title" className="font-semibold inline-flex items-center gap-2">
          <span aria-hidden className="w-2 h-2 rounded-full bg-ok" />
          {t.preview.title}
        </h2>
        {/* Which page of the store to look at. */}
        <div role="group" aria-label={t.preview.pages} className="inline-flex rounded-full bg-chip p-1 gap-0.5">
          {pages.map((p) => {
            const disabled = !urls[p.key];
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={at === p.key}
                disabled={disabled}
                title={disabled ? t.preview.noProduct : undefined}
                onClick={() => go(p.key)}
                className={`rounded-full px-3 min-h-9 text-[0.8rem] font-medium transition-colors duration-(--dur-fast) motion-reduce:transition-none disabled:opacity-45 disabled:cursor-not-allowed focus-visible:-outline-offset-2 ${
                  at === p.key ? "bg-surface text-ink shadow-soft" : "text-muted hover:text-ink"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* The phone. The screen shows the store in its own colours (not the dashboard's light/dark mode). */}
      <div className="max-lg:flex-1 max-lg:min-h-0 max-lg:px-3 max-lg:py-3">
        <div className="mx-auto w-full max-w-[22rem] max-lg:max-w-[calc(390px+0.75rem)] h-[min(46rem,calc(100dvh-14rem))] max-lg:h-full rounded-[44px] max-lg:rounded-[32px] bg-[#0f0c17] p-2.5 max-lg:p-1.5 shadow-lift dark:ring-1 dark:ring-line">
          <div ref={screenRef} className="relative h-full w-full overflow-hidden rounded-[34px] max-lg:rounded-[26px]" style={{ background: themeOf(look.theme).bg }}>
            <iframe
              ref={frameRef}
              src={urls.home!}
              title={f(t.preview.frame, { name: storeName })}
              onLoad={onLoad}
              className="absolute top-0 border-0"
              style={{
                background: themeOf(look.theme).bg,
                left: 0,
                width: PHONE_W,
                height: box.h / scale,
                transform: `scale(${scale})`,
                transformOrigin: "0 0",
              }}
            />
            {loading && (
              <div role="status" className="absolute inset-0 grid place-items-center bg-black/25">
                <span className="inline-flex items-center gap-2 rounded-full bg-black/75 text-white text-sm px-4 py-2 shadow-float">
                  <Spinner />
                  {t.preview.loading}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="hidden lg:block text-xs text-muted text-center leading-relaxed px-2">{t.preview.note}</p>

      {/* Phones: try themes without leaving the preview, then save. */}
      <div className="lg:hidden shrink-0 border-t border-line bg-surface px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] grid gap-3">
        <div role="radiogroup" aria-label={t.preview.quickTheme} className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-3 px-3">
          {THEMES.map((th) => (
            <label key={th.key} className="shrink-0 cursor-pointer grid justify-items-center gap-1 w-14">
              <input type="radio" name="theme-quick" value={th.key} checked={look.theme === th.key} onChange={() => onTheme(th.key)} className="peer sr-only" />
              <span
                aria-hidden
                className="relative w-11 h-11 rounded-full ring-1 ring-line overflow-hidden peer-checked:ring-[3px] peer-checked:ring-bayo peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-bayo"
                style={{ background: `linear-gradient(135deg, ${th.bg} 50%, ${th.card} 50%)` }}
              >
                <span className="absolute bottom-1.5 end-1.5 w-3 h-3 rounded-full ring-1 ring-black/10" style={{ background: look.accent }} />
              </span>
              <span className="text-[0.7rem] leading-tight text-center truncate w-full peer-checked:font-semibold peer-checked:text-ink text-muted">{t.themes[th.key].name}</span>
            </label>
          ))}
        </div>
        {saveButton}
      </div>
    </aside>
  );
});
