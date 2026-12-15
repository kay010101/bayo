"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CopyButton } from "@/components/CopyButton";
import { useI18n } from "@/i18n/client";
import { createTelegramLink, disconnectTelegram, sendTelegramTest, type TelegramState } from "./telegram-actions";

type Busy = "link" | "test" | "disconnect" | "check" | null;

/** "Get new orders on Telegram": connect with a one-time t.me link, then test or disconnect. */
export function TelegramForm({ available, connected }: { available: boolean; connected: boolean }) {
  const { m } = useI18n();
  const t = m.merchant.telegram;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<Busy>(null);
  const [link, setLink] = useState<string | null>(null);
  const [result, setResult] = useState<TelegramState>(undefined);
  const [checked, setChecked] = useState(false);

  const run = (which: Exclude<Busy, null>, action: () => Promise<TelegramState>, after?: (r: TelegramState) => void) => {
    setBusy(which);
    setResult(undefined);
    start(async () => {
      let r: TelegramState;
      try {
        r = await action();
      } catch {
        r = { error: t.failed };
      }
      setResult(r);
      after?.(r);
      setBusy(null);
    });
  };

  const gotLink = (r: TelegramState) => {
    if (!r?.link) return;
    setLink(r.link);
    setChecked(false);
  };

  const waiting = !connected && !!link;
  // Coming back from the Telegram app: look again whether the chat got linked.
  useEffect(() => {
    if (!waiting) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [waiting, router]);

  const label = (which: Busy, text: string) => (pending && busy === which ? m.common.loading : text);

  let body: React.ReactNode;
  if (!available) {
    body = <p className="text-sm text-muted">{t.unavailable}</p>;
  } else if (connected) {
    body = (
      <div className="grid gap-4">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ok">
            <span aria-hidden className="size-2 rounded-full bg-ok" />
            {t.connected}
          </span>
          <span className="text-sm text-muted">{t.connectedNote}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary max-sm:w-full" disabled={pending} aria-busy={pending && busy === "test"} onClick={() => run("test", sendTelegramTest)}>
            {label("test", t.test)}
          </button>
          <button
            type="button"
            className="btn btn-quiet max-sm:w-full"
            disabled={pending}
            aria-busy={pending && busy === "disconnect"}
            onClick={() => run("disconnect", disconnectTelegram, (r) => {
              if (r?.ok) setLink(null);
            })}
          >
            {label("disconnect", t.disconnect)}
          </button>
        </div>
      </div>
    );
  } else if (!link) {
    body = (
      <button
        type="button"
        className="btn btn-primary max-sm:w-full"
        disabled={pending}
        aria-busy={pending}
        onClick={() => run("link", createTelegramLink, gotLink)}
      >
        {label("link", t.connect)}
      </button>
    );
  } else {
    body = (
      <div className="grid gap-4">
        <p className="text-sm">{t.linkReady}</p>
        <div className="flex gap-2 items-stretch">
          <code className="input flex-1 min-w-0 text-sm truncate flex items-center" dir="ltr" title={link}>
            {link}
          </code>
          <CopyButton text={link} label={m.merchant.settings.copy} done={m.merchant.settings.copied} className="btn btn-quiet shrink-0 px-4 text-[0.9rem]" />
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn-primary max-sm:w-full">
            {t.open}
          </a>
          <button
            type="button"
            className="btn btn-quiet max-sm:w-full"
            disabled={pending}
            aria-busy={pending && busy === "check"}
            onClick={() => {
              setBusy("check");
              setResult(undefined);
              setChecked(true);
              start(() => {
                router.refresh();
                setBusy(null);
              });
            }}
          >
            {label("check", t.check)}
          </button>
          <button
            type="button"
            className="btn btn-quiet max-sm:w-full"
            disabled={pending}
            aria-busy={pending && busy === "link"}
            onClick={() => run("link", createTelegramLink, gotLink)}
          >
            {label("link", t.newLink)}
          </button>
        </div>
        {checked && !pending && (
          <p role="status" className="text-sm text-muted">
            {t.stillWaiting}
          </p>
        )}
      </div>
    );
  }

  return (
    <section id="set-telegram" aria-labelledby="set-telegram-title" className="panel p-5 md:p-6 scroll-mt-32 lg:scroll-mt-24">
      <h2 id="set-telegram-title" className="text-lg md:text-xl font-semibold">{t.title}</h2>
      <p className="text-sm text-muted mt-1">{t.note}</p>
      <div className="mt-5 grid gap-3">
        {body}
        {result && (result.ok || result.error) && (
          <p role={result.error ? "alert" : "status"} className={`text-sm font-medium ${result.error ? "text-bad" : "text-ok"}`}>
            {result.error ?? result.ok}
          </p>
        )}
      </div>
    </section>
  );
}
