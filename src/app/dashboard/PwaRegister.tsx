"use client";

import { useEffect, useSyncExternalStore } from "react";
import { DIR, HTML_LANG } from "@/i18n/config";
import { useI18n } from "@/i18n/client";

/** The service worker lives at the site root (public/sw.js) but only controls the dashboard. */
export const SW_URL = "/sw.js";
/** No trailing slash: the app's start page is /dashboard itself (Next redirects /dashboard/ to it). */
export const SW_SCOPE = "/dashboard";
/** Must match OFFLINE_CACHE / OFFLINE_URL in public/sw.js. */
const OFFLINE_CACHE = "bayo-offline-v1";
const OFFLINE_URL = "/dashboard/~offline";

/** Chrome/Edge/Samsung Internet's install event (not in the DOM typings). */
export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// beforeinstallprompt fires once per page load, often before the settings card mounts,
// so it is kept here (the layout mounts this on every dashboard page) and read with useInstallPrompt().
let deferred: InstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    emit();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The saved install prompt (Android Chrome) and whether the app was just installed. */
export function useInstallPrompt() {
  const prompt = useSyncExternalStore(subscribe, () => deferred, () => null);
  const installed = useSyncExternalStore(subscribe, () => installedNow, () => false);
  return {
    prompt,
    installed,
    /** Shows the browser's install dialog; true if the merchant accepted. */
    async install() {
      const e = deferred;
      if (!e) return false;
      deferred = null;
      emit();
      try {
        await e.prompt();
        const { outcome } = await e.userChoice;
        return outcome === "accepted";
      } catch {
        return false;
      }
    },
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Registers the service worker and stores the offline page in the merchant's language. Renders nothing. */
export function PwaRegister() {
  const { m, locale } = useI18n();
  const t = m.merchant.push.offline;

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE, updateViaCache: "none" }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!("caches" in window)) return;
    const html =
      `<!doctype html><html lang="${HTML_LANG[locale]}" dir="${DIR[locale]}"><head><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t.title)}</title>` +
      `<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;text-align:center;` +
      `font-family:"IBM Plex Sans Arabic",system-ui,sans-serif;background:#ecebf1;color:#1c1433}` +
      `p{color:#6b6480}button{font:inherit;font-weight:600;min-height:44px;padding:0 24px;border:0;border-radius:999px;background:#4f2bf5;color:#fff}` +
      `@media(prefers-color-scheme:dark){body{background:#110d1d;color:#edeaf6}p{color:#a49db8}button{background:#6d50ff}}` +
      `.tag{width:56px;height:56px;margin:0 auto 16px;border-radius:14px 26px 26px 14px;background:#ffd43b;transform:rotate(-6deg);display:grid;place-items:center}` +
      `.tag i{width:14px;height:14px;border-radius:50%;background:#1c1433}</style></head>` +
      `<body><main><div class="tag" aria-hidden="true"><i></i></div><h1>${esc(t.title)}</h1><p>${esc(t.body)}</p>` +
      `<button type="button" onclick="location.reload()">${esc(t.retry)}</button></main></body></html>`;
    caches
      .open(OFFLINE_CACHE)
      .then((c) => c.put(OFFLINE_URL, new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } })))
      .catch(() => {});
  }, [locale, t.title, t.body, t.retry]);

  return null;
}
