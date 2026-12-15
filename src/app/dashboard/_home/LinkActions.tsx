"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { Icon } from "../_ui/kit";
import { HomeIcon } from "./icons";

const noop = () => () => {};

/**
 * The store link as customers will open it. APP_URL may be unset (development): then the server hands over a
 * relative path and the browser's own origin goes in front. Before hydration the path alone is shown.
 */
export function useFullLink(link: string) {
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  return link.startsWith("/") ? `${origin}${link}` : link;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

/** A flag that turns itself off after `ms` (copied ticks). */
function useFlash(ms = 1800) {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const flash = useCallback(() => {
    setOn(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), ms);
  }, [ms]);
  return [on, flash] as const;
}

function Tick() {
  return <Icon name="check" className="w-[18px] h-[18px] text-ok" />;
}

export function CopyLinkButton({ link, className = "btn btn-sm btn-quiet" }: { link: string; className?: string }) {
  const { m } = useI18n();
  const t = m.dashboard.home;
  const full = useFullLink(link);
  const [copied, flash] = useFlash();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await copyText(full);
        flash();
      }}
    >
      {copied ? <Tick /> : <Icon name="copy" className="w-[18px] h-[18px] text-muted" />}
      <span aria-live="polite">{copied ? t.linkCopied : t.copyLink}</span>
    </button>
  );
}

/**
 * Web Share where the phone has it (Instagram, WhatsApp and the rest show up in the system sheet);
 * otherwise the link is copied and `onCopied` lets the caller explain where to paste it.
 */
export function ShareLinkButton({
  link,
  name,
  className = "btn btn-sm btn-quiet",
  onCopied,
}: {
  link: string;
  name: string;
  className?: string;
  onCopied?: () => void;
}) {
  const { m } = useI18n();
  const t = m.dashboard.home;
  const full = useFullLink(link);
  const [copied, flash] = useFlash(2400);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        if (typeof navigator.share === "function") {
          try {
            await navigator.share({ title: name, text: f(t.actions.shareText, { name }), url: full });
            return;
          } catch (e) {
            // They closed the sheet: nothing to do. Any other failure falls back to copying.
            if ((e as DOMException)?.name === "AbortError") return;
          }
        }
        await copyText(full);
        flash();
        onCopied?.();
      }}
    >
      {copied ? <Tick /> : <HomeIcon name="share" className="w-[18px] h-[18px]" />}
      <span aria-live="polite">{copied ? t.linkCopied : t.actions.share}</span>
    </button>
  );
}

/** Link + the four things merchants do most from home. Staff get no design button (owner only). */
export function QuickActions({ link, name, slug, owner }: { link: string; name: string; slug: string; owner: boolean }) {
  const { m } = useI18n();
  const t = m.dashboard.home;
  const full = useFullLink(link);
  const [hint, flashHint] = useFlash(4000);
  const tile = "btn min-h-12 px-3 text-[0.95rem] leading-tight text-center";
  // Phones: two per row; with three (staff) the last one takes the whole row.
  const last = owner ? "" : "max-sm:col-span-2";

  return (
    <section aria-labelledby="home-actions" className="panel p-5 md:p-6">
      <h2 id="home-actions" className="sr-only">
        {t.actions.title}
      </h2>
      <div className="flex items-center gap-3">
        <span aria-hidden className="w-10 h-10 shrink-0 rounded-full bg-chip text-bayo grid place-items-center">
          <Icon name="link" className="w-5 h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted leading-snug">{t.linkTitle}</p>
          {/* URLs read left to right; in RTL pages keep the line flush with the label above. Wrap, never truncate:
              the slug at the end is the part they need to see. */}
          <p className="font-semibold [overflow-wrap:anywhere] rtl:text-right leading-snug" dir="ltr">
            {full.replace(/^https?:\/\//, "")}
          </p>
        </div>
        <CopyLinkButton link={link} className="btn btn-sm btn-quiet shrink-0 max-sm:px-3" />
      </div>

      <div className={`mt-5 grid grid-cols-2 gap-2 ${owner ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        <Link href="/dashboard/products/new" className={`${tile} btn-primary`}>
          <Icon name="plus" className="w-[18px] h-[18px]" />
          {t.actions.addProduct}
        </Link>
        <ShareLinkButton link={link} name={name} className={`${tile} btn-quiet`} onCopied={flashHint} />
        <a href={`/s/${slug}`} target="_blank" rel="noopener" className={`${tile} btn-quiet ${last}`}>
          <Icon name="store" className="w-[18px] h-[18px] text-muted" />
          {t.actions.openStore}
        </a>
        {owner && (
          <Link href="/dashboard/design" className={`${tile} btn-quiet`}>
            <HomeIcon name="palette" className="w-[18px] h-[18px] text-muted" />
            {t.actions.design}
          </Link>
        )}
      </div>
      <p role="status" className={`text-sm text-muted text-center sm:text-start ${hint ? "mt-3" : "sr-only"}`}>
        {hint ? t.actions.shareCopied : ""}
      </p>
    </section>
  );
}
