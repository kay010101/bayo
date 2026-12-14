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
      <span aria-live="polite">{copied ? done ?? m.dashboard.copy.done : label}</span>
    </button>
  );
}
