"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { DESIGN_MESSAGE, applyDesign, isHex, isTheme, parseDesign, type StoreDesign, type ThemeKey } from "@/lib/store-design";
import { isDarkAccent } from "./accent";
import { inDesignPreview } from "./designPreview";

/** applyDesign plus the storefront's own data-accent-dark flag (not part of the store-design contract). */
function apply(root: HTMLElement, theme: ThemeKey, accent: string, design: StoreDesign) {
  applyDesign(root, theme, accent, design);
  root.toggleAttribute("data-accent-dark", isDarkAccent(accent));
}

type State = { theme: ThemeKey; accent: string; design: StoreDesign };

/** Tells the editor (the parent window) that the preview listens and wants the current design. */
const READY = "bayo:design-ready";

/**
 * Live preview for the store design editor. Does nothing unless the store runs inside an iframe opened with
 * `?design-preview=1`. Then it applies `{type: DESIGN_MESSAGE, theme, accent, design}` messages from the same
 * origin to the page (attributes and CSS variables only, no reload), keeps the shopper inside this store
 * (outside links, WhatsApp and Instagram do nothing) and never submits forms, so no test orders are placed.
 * Lives in the store layout, so it survives client-side navigation; the last design is re-applied on every page.
 */
export function DesignPreview({ slug }: { slug: string }) {
  const last = useRef<State | null>(null);
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    if (!inDesignPreview()) return;
    const root = document.querySelector<HTMLElement>(".sf");
    if (!root) return;
    const base = `/s/${slug}`;

    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const data = e.data as Record<string, unknown> | null;
      if (!data || typeof data !== "object" || data.type !== DESIGN_MESSAGE) return;
      const current = root!.getAttribute("data-theme");
      const theme = isTheme(data.theme) ? data.theme : isTheme(current) ? current : "soft";
      const saved = root!.style.getPropertyValue("--accent").trim();
      const accent = isHex(data.accent) ? data.accent : isHex(saved) ? saved : null;
      if (!accent) return;
      last.current = { theme, accent, design: parseDesign(data.design) };
      apply(root!, theme, accent, last.current.design);
    }

    // Only links that stay inside this store navigate.
    function onClick(e: MouseEvent) {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      let inside = false;
      try {
        const url = new URL(a.href, window.location.href);
        inside = url.origin === window.location.origin && (url.pathname === base || url.pathname.startsWith(`${base}/`));
      } catch {
        inside = false;
      }
      if (!inside || a.target === "_blank" || a.hasAttribute("download")) e.preventDefault();
    }
    // A preview never places orders, uploads receipts or sends reviews.
    function onSubmit(e: Event) {
      e.preventDefault();
      e.stopPropagation();
    }

    window.addEventListener("message", onMessage);
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    window.addEventListener("submit", onSubmit, true);
    window.parent.postMessage({ type: READY }, window.location.origin);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
      window.removeEventListener("submit", onSubmit, true);
    };
  }, [slug]);

  // A new page arrives with the saved design: put the one being edited back on it.
  useEffect(() => {
    const s = last.current;
    if (!s) return;
    const root = document.querySelector<HTMLElement>(".sf");
    if (root) apply(root, s.theme, s.accent, s.design);
  }, [pathname, search]);

  return null;
}
