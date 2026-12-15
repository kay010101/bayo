"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";

/** A field's error text. No live role: useFormFeedback decides how it is announced, so it is heard once. */
export function FieldMsg({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      className="text-sm font-medium text-bad flex items-start gap-1.5 transition-[opacity,translate] duration-(--dur-base) ease-(--ease-soft) starting:opacity-0 starting:-translate-y-1 motion-reduce:transition-none"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 mt-[0.2rem] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5v.01" />
      </svg>
      <span>{message}</span>
    </p>
  );
}

/** Label text of a field whose label is a separate <label htmlFor>, styled like `.field > span`. */
export const labelCls = "font-medium text-[0.95rem]";

/** Invalid inputs get a red border too (the text says what is wrong; the color is only a second cue). */
export const invalidCls =
  "aria-[invalid=true]:border-bad aria-[invalid=true]:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-bad)_14%,transparent)]";

/**
 * Password input with its own id (so a <label htmlFor> names it without pulling in the toggle's or the error's
 * text) and a 44px show/hide icon button. The button's name changes with what it will do ("show password" /
 * "hide password"), so it carries no aria-pressed as well; the same words are its tooltip.
 */
export function PasswordField({ id, name, autoComplete, invalid, describedBy, minLength = 6 }: {
  id: string;
  name: string;
  autoComplete: string;
  invalid?: boolean;
  describedBy?: string;
  minLength?: number;
}) {
  const [show, setShow] = useState(false);
  const { m } = useI18n();
  const t = m.dashboard.password;
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        className={`input pe-14 ${invalidCls}`}
        required
        minLength={minLength}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? t.hideLabel : t.showLabel}
        title={show ? t.hideLabel : t.showLabel}
        aria-controls={id}
        className="absolute inset-y-0 end-0.5 my-auto grid place-items-center w-11 h-11 rounded-full cursor-pointer text-muted hover:text-ink hover:bg-chip active:scale-[0.96] transition-[background-color,color,scale] duration-(--dur-fast) motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <svg viewBox="0 0 24 24" aria-hidden className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {show ? (
            // Eye with a slash: the password is visible, pressing hides it.
            <path d="M4 4l16 16M10.6 6.2c.5-.1.9-.1 1.4-.1 5 0 8.5 4.4 9.5 5.9-.6.9-1.6 2.2-3 3.4M6.5 7.6C4.6 9 3.2 10.9 2.5 12c1 1.5 4.5 5.9 9.5 5.9 1.2 0 2.4-.3 3.4-.7M9.9 9.9a3 3 0 0 0 4.2 4.2" />
          ) : (
            <>
              <path d="M2.5 12c1-1.5 4.5-5.9 9.5-5.9s8.5 4.4 9.5 5.9c-1 1.5-4.5 5.9-9.5 5.9S3.5 13.5 2.5 12z" />
              <circle cx="12" cy="12" r="3" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}

/** Arabic-Indic (٠-٩) and Persian/Kurdish (۰-۹) digits → 0-9. One character for one, so the caret stays put. */
const toLatin = (v: string) =>
  v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/**
 * Phone inputs (dir="ltr"): Arabic-keyboard digits become 0-9 as they are typed. Mixed with spaces they would
 * otherwise show their groups in reverse order inside the left-to-right field. The user's own spaces are kept.
 */
export function phoneInput(e: React.FormEvent<HTMLInputElement>) {
  const el = e.currentTarget;
  const next = toLatin(el.value);
  if (next === el.value) return;
  const { selectionStart, selectionEnd } = el;
  el.value = next;
  if (selectionStart != null && selectionEnd != null) el.setSelectionRange(selectionStart, selectionEnd);
}

/** On leaving the field, a complete Iraqi number is shown in the usual groups: 0770 123 4567 / +964 770 123 4567. */
export function phoneBlur(e: React.FocusEvent<HTMLInputElement>) {
  const el = e.currentTarget;
  const raw = toLatin(el.value).trim();
  const digits = raw.replace(/\D/g, "");
  let out: string | null = null;
  if (/^07\d{9}$/.test(digits)) out = digits.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3");
  else if (/^(00)?9647\d{9}$/.test(digits)) out = "+964 " + digits.replace(/^(00)?964/, "").replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");
  if (out && out !== el.value) el.value = out;
}
