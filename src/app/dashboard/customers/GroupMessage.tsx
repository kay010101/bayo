"use client";

import { useEffect, useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { count, f, num } from "@/i18n/format";
import { displayPhone } from "@/lib/iraq";
import { BTN_WHATSAPP, Icon } from "../_ui/kit";

type Recipient = { name: string; phone: string };

/**
 * CSV cell, same rules as the orders export: text a spreadsheet would run as a formula gets a leading apostrophe
 * (names come from strangers filling the checkout).
 */
function cell(v: string) {
  let s = v.replace(/\r\n|\r|\n/g, " ");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",;\s]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * "Message the group" for the filtered customers list. wa.me can't broadcast, so the merchant writes one message and
 * opens the chats one by one (each tap opens the next customer's chat with the message filled in). Blocked numbers
 * are never in `recipients`. Also: copy all numbers, and the whole filtered list as CSV.
 */
export function GroupMessage({
  recipients,
  blocked,
  defaultText,
  csvHeader,
  csvRows,
  fileName,
}: {
  recipients: Recipient[];
  blocked: number;
  defaultText: string;
  csvHeader: string[];
  csvRows: string[][];
  fileName: string;
}) {
  const { m, locale } = useI18n();
  const t = m.dashboard.customers.group;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(defaultText);
  const [i, setI] = useState(0);
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const [copied, setCopied] = useState(false);
  const panelId = useId();
  const n = recipients.length;
  const cur = recipients[i];
  const done = i >= n;

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const href = (r: Recipient) => `https://wa.me/${r.phone}?text=${encodeURIComponent(f(text, { name: r.name.trim() || "" }).replace(/ {2,}/g, " "))}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(recipients.map((r) => `+${r.phone}`).join("\n"));
      setCopied(true);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };

  const download = () => {
    const lines = [csvHeader, ...csvRows].map((row) => row.map(cell).join(","));
    // BOM so spreadsheet apps read Arabic and Kurdish as UTF-8.
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section aria-labelledby={`${panelId}-h`} className="panel p-4 md:p-5 grid gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex-1 min-w-[12rem]">
          <h3 id={`${panelId}-h`} className="font-semibold">
            {t.title}
          </h3>
          <p className="text-sm text-muted">
            {count(n, t.recipients, locale)}
            {blocked > 0 && <> · {f(t.excluded, { n: num(blocked, locale) })}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>.btn]:flex-1">
          {!open && n > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-primary min-h-11 sm:min-h-9"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen(true)}
            >
              <Icon name="chat" />
              {t.start}
            </button>
          )}
          <button type="button" className="btn btn-sm btn-quiet min-h-11 sm:min-h-9" onClick={copy} disabled={!n}>
            <Icon name={copied ? "check" : "copy"} />
            {copied ? t.copied : t.copy}
          </button>
          <button type="button" className="btn btn-sm btn-quiet min-h-11 sm:min-h-9" onClick={download}>
            <Icon name="download" />
            {t.csv}
          </button>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {copied ? t.copied : ""}
      </p>

      {open && (
        <div id={panelId} className="grid gap-4 border-t border-line pt-4">
          <p className="text-sm text-muted leading-relaxed">{t.intro}</p>
          <label className="field">
            <span>{t.message}</span>
            <textarea className="input min-h-24 py-2.5 leading-relaxed" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
            <small>{t.help}</small>
          </label>

          {done ? (
            <div className="rounded-[20px] bg-paper/70 p-4 flex flex-wrap items-center gap-3">
              <Icon name="check" className="w-5 h-5 text-ok" />
              <p className="flex-1 min-w-[10rem] font-medium">{t.finished}</p>
              <button type="button" className="btn btn-sm btn-quiet min-h-11 sm:min-h-9" onClick={() => setI(0)}>
                <Icon name="refresh" />
                {t.restart}
              </button>
              <button type="button" className="btn btn-sm btn-quiet min-h-11 sm:min-h-9" onClick={() => setOpen(false)}>
                {t.close}
              </button>
            </div>
          ) : (
            cur && (
              <div className="rounded-[20px] bg-paper/70 p-4 grid gap-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted tabular-nums">{f(t.progress, { i: num(i + 1, locale), n: num(n, locale) })}</span>
                  <bdi dir="ltr" className="text-muted tabular-nums">
                    {displayPhone(cur.phone)}
                  </bdi>
                </div>
                <a
                  href={href(cur)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`btn ${BTN_WHATSAPP} min-h-12 w-full active:scale-[0.98] motion-reduce:active:scale-100`}
                  onClick={() => {
                    setOpened((s) => new Set(s).add(cur.phone));
                    // The tab opened with this href; the button now points at the next customer.
                    setTimeout(() => setI((x) => x + 1), 0);
                  }}
                >
                  <Icon name="chat" />
                  <span className="truncate">{f(t.open, { name: cur.name || displayPhone(cur.phone) })}</span>
                </a>
                <div className="flex justify-between gap-2">
                  <button type="button" className="btn btn-sm btn-quiet min-h-11 sm:min-h-9" disabled={i === 0} onClick={() => setI((x) => Math.max(0, x - 1))}>
                    <Icon name="back" flip />
                    {t.prev}
                  </button>
                  <button type="button" className="btn btn-sm btn-quiet min-h-11 sm:min-h-9" onClick={() => setI((x) => x + 1)}>
                    {t.next}
                    <Icon name="chevron" flip />
                  </button>
                </div>
              </div>
            )
          )}

          {/* Compact list: where we are, who was opened; tap a name to jump to it. */}
          <ol className="max-h-64 overflow-y-auto rounded-[20px] border border-line divide-y divide-line text-sm">
            {recipients.map((r, k) => (
              <li key={r.phone}>
                <button
                  type="button"
                  onClick={() => setI(k)}
                  aria-current={k === i ? "step" : undefined}
                  className={`w-full flex items-center gap-3 px-4 min-h-11 text-start transition-colors duration-(--dur-fast) motion-reduce:transition-none hover:bg-paper/60 focus-visible:-outline-offset-2 ${
                    k === i ? "bg-bayo/10 dark:bg-bayo/20 font-medium" : ""
                  }`}
                >
                  <span className="w-6 shrink-0 text-muted tabular-nums">{num(k + 1, locale)}</span>
                  <span className="flex-1 min-w-0 truncate">{r.name || displayPhone(r.phone)}</span>
                  {opened.has(r.phone) && (
                    <span className="inline-flex items-center gap-1 text-ok text-xs shrink-0">
                      <Icon name="check" className="w-4 h-4" />
                      {t.sent}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
