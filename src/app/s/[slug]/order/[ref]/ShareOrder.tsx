"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { CheckIcon } from "../../_ui/icons";

/**
 * Share this order's page (e.g. with whoever will receive it): the phone's share sheet where there is one,
 * otherwise the link is copied. The page shows no personal details, so the link is safe to pass on.
 */
export function ShareOrder({ title, text }: { title: string; text: string }) {
  const { m } = useI18n();
  const t = m.store.orderPage;
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href.split(/[?#]/)[0];
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (e) {
        // Closing the share sheet is not an error; anything else falls back to copying.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button type="button" onClick={share} className="sf-muted sf-link inline-flex items-center gap-1.5 min-h-11 text-sm">
      {copied ? (
        <CheckIcon className="sf-tick w-4 h-4" />
      ) : (
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
          <path d="M5 12.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5" />
        </svg>
      )}
      <span aria-live="polite">{copied ? t.shareCopied : t.share}</span>
    </button>
  );
}
