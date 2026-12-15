"use client";

import { useActionState } from "react";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { saveMarketing, type MarketingState } from "./marketing-actions";

/** "Marketing": the store's Meta (Instagram/Facebook) and TikTok pixel IDs. Empty = off. */
export function MarketingForm({ meta, tiktok }: { meta: string; tiktok: string }) {
  const { m } = useI18n();
  const t = m.merchant.marketing;
  const [state, action] = useActionState<MarketingState, FormData>(saveMarketing, undefined);
  const bad = (k: "meta" | "tiktok") => !!state?.error && state.field === k;

  const field = (k: "meta" | "tiktok", label: string, help: string, placeholder: string, value: string) => (
    <label className="field">
      <span className="flex flex-wrap items-center gap-2">
        {label}
        {value && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ok">
            <span aria-hidden className="size-2 rounded-full bg-ok" />
            {t.active}
          </span>
        )}
      </span>
      <input
        name={k}
        className="input"
        defaultValue={value}
        placeholder={placeholder}
        dir="ltr"
        inputMode={k === "meta" ? "numeric" : "text"}
        autoComplete="off"
        autoCapitalize={k === "tiktok" ? "characters" : "off"}
        spellCheck={false}
        aria-invalid={bad(k) || undefined}
        aria-describedby={`mk-${k}-help`}
      />
      <small id={`mk-${k}-help`} className="text-sm text-muted">
        {help}
      </small>
    </label>
  );

  return (
    <section id="set-marketing" aria-labelledby="set-marketing-title" className="panel p-5 md:p-6 scroll-mt-32 lg:scroll-mt-24">
      <h2 id="set-marketing-title" className="text-lg md:text-xl font-semibold">{t.title}</h2>
      <p className="text-sm text-muted mt-1">{t.note}</p>
      {/* Keyed by the saved IDs: after saving, the inputs show the clean ID even if the whole code was pasted. */}
      <form key={`${meta}|${tiktok}`} action={action} onReset={keepFormValues} className="mt-5 grid gap-5" noValidate>
        <div className="grid sm:grid-cols-2 gap-5 items-start">
          <div className="grid gap-2">
            {field("meta", t.metaLabel, t.metaHelp, t.metaPlaceholder, meta)}
            <p className="text-sm text-muted">{t.matchingTip}</p>
          </div>
          {field("tiktok", t.tiktokLabel, t.tiktokHelp, t.tiktokPlaceholder, tiktok)}
        </div>
        <p className="text-sm text-muted">
          {t.privacy} {t.clearHint}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-5">
          <SubmitButton className="btn btn-primary max-sm:w-full" pending={m.common.loading}>
            {t.save}
          </SubmitButton>
          {state && (state.ok || state.error) && (
            <p role={state.error ? "alert" : "status"} className={`text-sm font-medium ${state.error ? "text-bad" : "text-ok"}`}>
              {state.error ?? state.ok}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
