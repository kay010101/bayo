"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";
import { aiStatus, writeDescription, type AiStatus } from "./ai-actions";
import { Spinner } from "@/components/FormBits";
import { Icon } from "../_ui/kit";

/** "Size: S, M; Color: Red" from the form's hidden options JSON. */
function optionsText(raw: string): string {
  try {
    const list = JSON.parse(raw) as { name?: unknown; values?: unknown }[];
    if (!Array.isArray(list)) return "";
    return list
      .map((o) => {
        const name = typeof o?.name === "string" ? o.name.trim() : "";
        const values = Array.isArray(o?.values) ? o.values.filter((v): v is string => typeof v === "string" && v.trim() !== "") : [];
        return name && values.length ? `${name}: ${values.join(", ")}` : "";
      })
      .filter(Boolean)
      .join("; ")
      .slice(0, 300);
  } catch {
    return "";
  }
}

/**
 * "✨ Write description" for the product form. Reads the photo, name, price, category and options from the
 * surrounding <form>, and fills the textarea `textareaId` (asks before replacing text the merchant typed).
 * `enabled` comes from the server (Boolean(ANTHROPIC_API_KEY)); when it is not passed the status call decides.
 */
export function AiDescribe({ textareaId, enabled }: { textareaId: string; enabled?: boolean }) {
  const { m, locale } = useI18n();
  const t = m.dashboard.ai;
  const btn = useRef<HTMLButtonElement>(null);
  const msgId = useId();
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [error, setError] = useState<{ text: string; upgrade?: boolean } | null>(null);
  const [done, setDone] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (enabled === false) return;
    let live = true;
    aiStatus()
      .then((s) => live && setStatus(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [enabled]);

  const on = enabled !== false && (status ? status.enabled : enabled === true);
  const remaining = status?.remaining;

  if (enabled === false || (status && !status.enabled)) {
    return <p className="text-sm text-muted">{t.unavailable}</p>;
  }

  function run() {
    const form = btn.current?.form;
    const area = document.getElementById(textareaId) as HTMLTextAreaElement | null;
    if (!form || !area) return;
    setError(null);
    setDone("");
    const fd = new FormData(form);
    const imageId = String(fd.get("images") ?? "").split(",")[0]?.trim() || undefined;
    const name = String(fd.get("name") ?? "").trim();
    if (!imageId && !name) {
      setError({ text: t.needInput });
      return;
    }
    if (area.value.trim() && !window.confirm(t.confirmReplace)) return;
    start(async () => {
      try {
        const res = await writeDescription({
          imageId,
          name: name.slice(0, 120),
          price: String(fd.get("price") ?? "").slice(0, 20),
          category: String(fd.get("category") ?? "").slice(0, 60),
          options: optionsText(String(fd.get("options") ?? "[]")),
        });
        if (res.remaining != null) setStatus((s) => (s ? { ...s, remaining: res.remaining! } : s));
        if (res.ok) {
          area.value = res.text;
          area.dispatchEvent(new Event("input", { bubbles: true }));
          area.focus();
          setDone(t.done);
        } else {
          setError({ text: res.error, upgrade: res.upgrade });
        }
      } catch {
        setError({ text: t.failed });
      }
    });
  }

  return (
    <div className="grid gap-1 justify-items-start">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          ref={btn}
          type="button"
          onClick={run}
          disabled={!on || pending || remaining === 0}
          aria-busy={pending}
          aria-describedby={msgId}
          title={t.hint}
          className="btn btn-sm btn-quiet max-sm:min-h-11"
        >
          {pending ? <Spinner className="w-4 h-4" /> : <Icon name="sparkle" className="w-4 h-4 text-bayo" />}
          {pending ? t.writing : t.button}
        </button>
        {remaining != null && <span className="text-sm text-muted tabular-nums">{f(t.remaining, { n: num(remaining, locale) })}</span>}
      </div>
      <div id={msgId}>
        {error ? (
          <p role="alert" className="text-sm text-bad">
            {error.text}{" "}
            {error.upgrade && (
              <Link href="/dashboard/billing?plan=pro" className="text-bayo underline underline-offset-2">
                {t.upgrade}
              </Link>
            )}
          </p>
        ) : remaining === 0 ? (
          <p className="text-sm text-muted">
            {f(t.quotaOver, { n: num(status?.limit ?? 0, locale) })}{" "}
            <Link href="/dashboard/billing?plan=pro" className="text-bayo underline underline-offset-2">
              {t.upgrade}
            </Link>
          </p>
        ) : null}
        <p role="status" aria-live="polite" className={done ? "text-sm font-medium text-ok" : "sr-only"}>
          {done}
        </p>
      </div>
    </div>
  );
}
