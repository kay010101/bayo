"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";

export function CopyButton({ text, label, done, className = "btn btn-sm btn-quiet" }: {
  text: string;
  label: string;
  done?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const { m } = useI18n();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {/* A tick confirms the copy. */}
      {copied && (
        <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )}
      <span aria-live="polite">{copied ? done ?? m.dashboard.copy.done : label}</span>
    </button>
  );
}
