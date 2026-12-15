"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signup, type FormState } from "../actions";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { FieldMsg, PasswordField, invalidCls, labelCls, phoneBlur, phoneInput } from "../fields";
import { errProps, useFormFeedback } from "../useFormFeedback";

/** Arabic-script letters (Arabic and Kurdish). */
const ARABIC_SCRIPT = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/;
const toLatinDigits = (v: string) =>
  v.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

function toSlug(v: string) {
  return toLatinDigits(v)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-/, "")
    .slice(0, 30);
}

export function SignupForm({ trialDays }: { trialDays: number }) {
  const { m } = useI18n();
  const t = m.auth.signup;
  const [state, action] = useActionState<FormState, FormData>(signup, undefined);
  const { formRef, live } = useFormFeedback(state);
  const [slug, setSlug] = useState(state?.values?.slug ?? "");
  // The merchant typed letters a link can't hold (Arabic, Kurdish): say so instead of dropping them silently.
  const [slugDropped, setSlugDropped] = useState(false);
  // Until they edit the link themselves, it follows an English store name.
  const [slugTouched, setSlugTouched] = useState(!!state?.values?.slug);
  // For a store name in Arabic script there is no link to derive: offer "store" + 4 digits instead.
  const [suggestion, setSuggestion] = useState("");

  function onName(value: string) {
    if (slugTouched) return;
    if (ARABIC_SCRIPT.test(value)) {
      setSlug("");
      if (!suggestion) setSuggestion(`store${1000 + Math.floor(Math.random() * 9000)}`);
    } else setSlug(toSlug(value).replace(/-+$/, ""));
  }

  function onSlug(raw: string) {
    setSlugTouched(true);
    const next = toSlug(raw);
    // Something other than ASCII (or Arabic digits, which become 0-9) was dropped from what they typed.
    // The hint then stays until the link has a valid shape.
    if (/[^\x00-\x7f\u0660-\u0669\u06f0-\u06f9]/.test(raw)) setSlugDropped(true);
    setSlug(next);
  }
  const err = (f: string) => state?.field === f;
  const msg = (f: string) => (err(f) ? state?.error : undefined);
  const slugShapeOk = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(slug);
  // An error that is not about one field (sign-ups were just closed): shown above the button.
  const formErr = state?.error && !state.field ? state.error : undefined;

  return (
    <>
      <h1 className="text-[2rem] sm:text-4xl font-bold">{t.title}</h1>
      <p className="mt-3 text-muted">{f(t.sub, { days: trialDays })}</p>

      <form ref={formRef} action={action} className="mt-9 grid gap-6" noValidate>
        {live}
        <div className="field">
          <label htmlFor="su-name" className={labelCls}>{t.name}</label>
          <input
            id="su-name"
            name="name"
            className={`input ${invalidCls}`}
            required
            autoComplete="organization"
            defaultValue={state?.values?.name}
            onChange={(e) => onName(e.target.value)}
            placeholder={t.namePlaceholder}
            {...errProps(err("name"), "name-err")}
          />
          <FieldMsg id="name-err" message={msg("name")} />
        </div>

        <div className="field">
          <label htmlFor="su-slug" className={labelCls}>{t.slug}</label>
          {/* The prefix and the input read as one field: the address is its own live preview while they type.
              Border and ring match .input (and .input:focus), red when the server refused the link. */}
          <div
            className={`flex items-stretch rounded-[12px] border bg-surface overflow-hidden transition-[border-color,box-shadow] duration-(--dur-fast) motion-reduce:transition-none ${
              err("slug")
                ? "border-bad shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-bad)_14%,transparent)]"
                : "border-field focus-within:border-bayo focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-bayo)_22%,transparent)]"
            }`}
            dir="ltr"
          >
            <span className="ps-3.5 pe-1 grid place-items-center text-muted select-none" aria-hidden>bayo/s/</span>
            <input
              id="su-slug"
              name="slug"
              className="flex-1 min-w-0 min-h-[46px] ps-0 pe-3 outline-none bg-transparent font-medium placeholder:font-normal"
              required
              value={slug}
              onChange={(e) => onSlug(e.target.value)}
              placeholder="lamsa-store"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              {...errProps(err("slug"), "slug-err", "slug-help")}
            />
            {/* The link has the right shape (3 to 30 letters, digits or dashes). Whether it is free is the server's answer. */}
            {slugShapeOk && !err("slug") && (
              <span className="grid place-items-center pe-3.5 text-ok transition-[opacity,scale] duration-(--dur-base) ease-(--ease-soft) starting:opacity-0 starting:scale-75 motion-reduce:transition-none" aria-hidden>
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M8 12.5l2.7 2.7L16 9.8" />
                </svg>
              </span>
            )}
          </div>
          <small id="slug-help">{t.slugHelp}</small>
          {/* Polite live text: heard once when Arabic letters were dropped, without moving focus. */}
          <p role="status" className={slugDropped && !slugShapeOk ? "text-sm font-medium" : "sr-only"}>
            {slugDropped && !slugShapeOk ? t.slugLatin : ""}
          </p>
          {!slug && suggestion && (
            <button
              type="button"
              onClick={() => {
                setSlug(suggestion);
                setSlugTouched(true);
                setSlugDropped(false);
              }}
              className="justify-self-start inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 px-3.5 rounded-full bg-chip text-sm font-medium hover:bg-line/70 active:scale-[0.98] transition-[background-color,scale] duration-(--dur-fast) motion-reduce:transition-none motion-reduce:active:scale-100"
            >
              <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 text-bayo" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
              </svg>
              {/* The link sits where {slug} is in the sentence ("استخدم …" / "… بەکاربهێنە" / "Use …"). */}
              {t.slugSuggest.split("{slug}").map((part, i) => (
                <span key={i} className="contents">
                  {i > 0 && <bdi dir="ltr" className="font-semibold">{suggestion}</bdi>}
                  {part.trim() && <span>{part.trim()}</span>}
                </span>
              ))}
            </button>
          )}
          <FieldMsg id="slug-err" message={msg("slug")} />
        </div>

        <div className="field">
          <label htmlFor="su-phone" className={labelCls}>{m.auth.phone}</label>
          <input
            id="su-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className={`input ${invalidCls}`}
            dir="ltr"
            required
            defaultValue={state?.values?.phone}
            placeholder="0770 123 4567"
            onInput={phoneInput}
            onBlur={phoneBlur}
            {...errProps(err("phone"), "phone-err", "phone-help")}
          />
          <small id="phone-help">{t.phoneHelp}</small>
          <FieldMsg id="phone-err" message={msg("phone")} />
        </div>

        <div className="field">
          <label htmlFor="su-password" className={labelCls}>{m.auth.password}</label>
          <PasswordField
            id="su-password"
            name="password"
            autoComplete="new-password"
            invalid={err("password")}
            describedBy={errProps(err("password"), "pw-err", "pw-help")["aria-describedby"]}
          />
          <small id="pw-help">{t.passwordHelp}</small>
          <FieldMsg id="pw-err" message={msg("password")} />
        </div>

        <FieldMsg id="form-err" message={formErr} />
        <SubmitButton className="btn btn-primary w-full mt-1 active:scale-[0.98] motion-reduce:active:scale-100" pending={t.pending}>{t.submit}</SubmitButton>
      </form>

      <p className="mt-7 text-center text-muted">
        {t.haveAccount}{" "}
        <Link href="/login" className="inline-flex items-center min-h-11 text-bayo font-medium underline underline-offset-4 decoration-1 hover:decoration-2">
          {t.login}
        </Link>
      </p>
    </>
  );
}
