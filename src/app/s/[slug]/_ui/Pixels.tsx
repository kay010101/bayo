"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { inDesignPreview } from "./designPreview";
import { setPixelIds, track } from "./pixel";

// Same rules as the settings form. Checked again here because the IDs go inside an inline script.
const META = /^\d{10,20}$/;
const TIKTOK = /^[A-Z0-9]{15,30}$/;

/**
 * The store's Meta and TikTok pixels: official base snippets (without their built-in first page view),
 * loaded only when the merchant set an ID, plus a PageView on every page change inside the store.
 */
export function Pixels({ meta, tiktok }: { meta: string; tiktok: string }) {
  const metaId = META.test(meta) ? meta : "";
  const tiktokId = TIKTOK.test(tiktok) ? tiktok : "";
  const pathname = usePathname();

  // Runs after the <Script> children's effects, which inject (and so run) the inline snippets.
  // In the design editor's live preview no event is sent (without IDs, track() drops everything).
  useEffect(() => {
    if (inDesignPreview()) return;
    setPixelIds({ meta: metaId, tiktok: tiktokId });
    return () => setPixelIds(null);
  }, [metaId, tiktokId]);

  useEffect(() => {
    if ((metaId || tiktokId) && !inDesignPreview()) track("PageView", { ids: [pathname] });
  }, [pathname, metaId, tiktokId]);

  return (
    <>
      {metaId && (
        <Script id={`meta-pixel-${metaId}`} strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('set','autoConfig',false,'${metaId}');
fbq('init','${metaId}');`}
        </Script>
      )}
      {tiktokId && (
        <Script id={`tiktok-pixel-${tiktokId}`} strategy="afterInteractive">
          {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=d.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=d.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};
ttq.load('${tiktokId}');}(window,document,'ttq');`}
        </Script>
      )}
    </>
  );
}
