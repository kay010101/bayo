"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { READY_TAGS, type ReadyTag } from "@/lib/traffic-source";

/**
 * The store link with ?ref=<tag> for each place a merchant shares it (bio, story, ad…), one copy button per row.
 * `base` may be a path when APP_URL isn't set; the browser's origin fills it in.
 */
export function CopyLinks({ base }: { base: string }) {
  const { m } = useI18n();
  const t = m.dashboard.reports.sources;
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<ReadyTag | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!/^https?:\/\//.test(base)) queueMicrotask(() => setOrigin(window.location.origin));
    return () => window.clearTimeout(timer.current);
  }, [base]);

  const url = (tag: ReadyTag) => `${origin}${base}?ref=${tag}`;

  const copy = async (tag: ReadyTag) => {
    const text = url(tag);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older in-app browsers: fall back to a selected text field.
      const el = document.createElement("textarea");
      el.value = text;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand("copy");
      } finally {
        el.remove();
      }
    }
    setCopied(tag);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 2000);
  };

  return (
    <ul className="mt-4 grid gap-2 sm:grid-cols-2">
      {READY_TAGS.map((tag) => {
        const name = t.tags[tag];
        const done = copied === tag;
        return (
          <li key={tag} className="flex items-center gap-3 rounded-[20px] border border-line bg-surface ps-4 pe-2 py-2 min-w-0">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">{name}</div>
              <div dir="ltr" className="text-xs text-muted truncate text-start [unicode-bidi:plaintext]">
                {url(tag).replace(/^https?:\/\//, "")}
              </div>
            </div>
            <button
              type="button"
              onClick={() => copy(tag)}
              aria-label={f(t.links.copyAria, { name })}
              className="btn btn-sm btn-quiet shrink-0 min-h-11 sm:min-h-10 active:scale-[.98] motion-reduce:active:scale-100"
            >
              {done ? (
                <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4 text-ok" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5 10 17l9-10" />
                </svg>
              ) : (
                <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="8" y="8" width="12" height="12" rx="2.5" />
                  <path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" />
                </svg>
              )}
              <span aria-live="polite">{done ? t.links.copied : t.links.copy}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
